"use client";
// The runs a merchant has, with the numbers the database counted.
//
// Every figure here comes from `run_totals` (a view) — the screen adds nothing up itself, so what it
// prints cannot drift from the rows behind it.
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { Badge, Banner, Button, EmptyState, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError } from "@/lib/ui/error-text";

type Total = {
  run_id: string;
  status: string;
  started_at: string | null;
  finished_at: string | null;
  stages_total: number;
  stages_done: number;
  stages_flagged: number;
  stages_needs_user: number;
  stages_rejected: number;
  stages_pending: number;
  tokens_in: number;
  tokens_out: number;
};

type Tone = "success" | "warning" | "error" | "info" | "neutral";

const RUN_STATUS: Record<string, string> = {
  queued: "في الطابور",
  running: "بيشتغل",
  paused_approval: "واقف على موافقة",
  paused_quota: "واقف على الحصة",
  stalled: "واقف — محتاج إعادة تشغيل",
  done: "خلص",
  failed: "فشل",
  canceled: "اتلغى",
};

const RUN_TONE: Record<string, Tone> = {
  queued: "neutral",
  running: "info",
  paused_approval: "warning",
  paused_quota: "warning",
  stalled: "warning",
  done: "success",
  failed: "error",
  canceled: "neutral",
};

function when(value: string | null): string {
  return value ? new Date(value).toLocaleString("ar-EG-u-nu-latn") : "مش مسجّل";
}

function Runs() {
  const router = useRouter();
  const [rows, setRows] = useState<Total[]>([]);
  // Which project each run belongs to, so a stopped run can offer the way back to it.
  const [projects, setProjects] = useState<Record<string, string>>({});
  /** The project's own name per id, so a row is titled «متجر ساعة» instead of a hex run id. */
  const [projectNames, setProjectNames] = useState<Record<string, string>>({});
  /** Where each stalled run actually resumes: the first stage the route would run, counted 1..N. */
  const [resumeAt, setResumeAt] = useState<Record<string, number>>({});
  /** Runs that executed on the offset roster: their output is history, not a result. */
  const [legacy, setLegacy] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const stalled = rows.filter((run) => run.stages_pending > 0 && run.status !== "done");
  // The table keys its rows by `id`; a run's own key is `run_id`, so the view gets one without the
  // figures being touched.
  const tableRows: Array<Total & { id: string }> = rows.map((run) => ({ ...run, id: run.run_id }));
  // The same count the run page prints: everything from the first stage that will run, to the end.
  const remaining = (run: Total) => {
    const at = resumeAt[run.run_id];
    return at ? run.stages_total - at + 1 : run.stages_pending;
  };

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const { rows: workspaces, error: wsErr } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    const activeId = pickActive(workspaces, chosenWorkspace());
    if (wsErr || !activeId) {
      setError(wsErr ?? "مفيش مساحة عمل مرتبطة بحسابك.");
      setLoading(false);
      return;
    }
    const { data, error: readError } = await sb
      .from("run_totals")
      .select("run_id,status,started_at,finished_at,stages_total,stages_done,stages_flagged,stages_needs_user,stages_rejected,stages_pending,tokens_in,tokens_out")
      .eq("workspace_id", activeId)
      .order("started_at", { ascending: false })
      .limit(50);
    if (readError) setError(humanError(readError));
    setRows((data ?? []) as Total[]);
    const ids = (data ?? []).map((row) => (row as Total).run_id);
    if (ids.length) {
      // `legacy_unreliable` is added by 0129; reading it before the migration is applied would fail
      // the whole read, so the column is asked for and the read is repeated without it if the database
      // does not have it yet. A run that ran on the offset roster is labelled, never silently shown as
      // a result.
      let ownerQuery = await sb.from("runs").select("id,project_id,legacy_unreliable").in("id", ids);
      if (ownerQuery.error && /legacy_unreliable/i.test(ownerQuery.error.message)) {
        ownerQuery = (await sb.from("runs").select("id,project_id").in("id", ids)) as typeof ownerQuery;
      }
      const owners = ownerQuery.data;
      const ownersError = ownerQuery.error;
      setLegacy(new Set(
        ((owners ?? []) as Array<{ id: string; legacy_unreliable?: boolean }>)
          .filter((row) => row.legacy_unreliable === true)
          .map((row) => row.id),
      ));
      // A failed read here is not "no project": the names would go blank and the next stage would be
      // computed from nothing. The list says it could not be read instead.
      if (ownersError) setError(humanError(ownersError));
      setProjects(Object.fromEntries(((owners ?? []) as Array<{ id: string; project_id: string | null }>).map((row) => [row.id, row.project_id ?? ""])));
      const projectIds = Array.from(new Set(((owners ?? []) as Array<{ id: string; project_id: string | null }>).map((row) => row.project_id).filter((value): value is string => Boolean(value))));
      if (projectIds.length) {
        const { data: named } = await sb.from("projects").select("id,product_name").in("id", projectIds);
        setProjectNames(Object.fromEntries(((named ?? []) as Array<{ id: string; product_name: string | null }>).map((row) => [row.id, row.product_name ?? ""])));
      }
      // The first stage that will actually run: pending, rejected, or running long enough that the
      // route releases it. Counting only pending points one stage late — the same number the run
      // page shows has to come from the same rule.
      const { data: stageRows, error: stagesError } = await sb
        .from("run_stages")
        .select("run_id,stage_no,status,started_at")
        .in("run_id", ids)
        .order("stage_no", { ascending: true });
      if (stagesError) setError(humanError(stagesError));
      const byRun: Record<string, Array<{ stage_no: number; status: string; started_at: string | null }>> = {};
      for (const row of (stageRows ?? []) as Array<{ run_id: string; stage_no: number; status: string; started_at: string | null }>) {
        byRun[row.run_id] = [...(byRun[row.run_id] ?? []), row];
      }
      const next: Record<string, number> = {};
      for (const [runId, list] of Object.entries(byRun)) {
        const stale = (row: { status: string; started_at: string | null }) =>
          row.status === "running" && row.started_at !== null && Date.now() - new Date(row.started_at).getTime() > 120_000;
        const index = list.findIndex((row) => row.status === "pending" || row.status === "rejected" || stale(row));
        if (index >= 0) next[runId] = index + 1;
      }
      setResumeAt(next);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Once every quarter of an hour, ask the Worker to close the runs nobody is driving. The database
  // function needs the service key, and this screen is where a stale run is noticed.
  useEffect(() => {
    const key = "mma-stall-sweep";
    try {
      const last = Number(localStorage.getItem(key) ?? "0");
      if (Date.now() - last < 15 * 60 * 1000) return;
      localStorage.setItem(key, String(Date.now()));
    } catch {
      // A browser that refuses storage still gets the sweep on every visit.
    }
    void (async () => {
      const { supabase } = await import("@/lib/supabase");
      const token = (await supabase().auth.getSession()).data.session?.access_token ?? "";
      await fetch("/api/run/stall", { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {} }).catch(() => {});
    })();
  }, []);

  return (
    <AuthGuard>
      <Shell title="الرنات">
        <PageHeader
          eyebrow="التشغيل"
          title="الرنات"
          description="كل تشغيلة على حدة: المراحل اللي خلصت، اللي وقفت، واللي محتاجة تدخلك. الأرقام من قاعدة البيانات نفسها، والشاشة مش بتجمع حاجة بنفسها."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{toArabicDigits(String(rows.length))} رن · آخر 50</Badge>}
              {stalled.length ? <Badge tone="warning">{toArabicDigits(String(stalled.length))} واقف</Badge> : null}
              <Button kind="secondary" onClick={() => void load()} loading={loading}>حدّث</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="القراءة ماحصلتش">{error}</Banner> : null}

          {stalled.length > 0 && !loading ? (
            <Banner tone="warning" title={stalled.length === 1 ? "فيه رن واقف محتاج ضغطة" : `فيه ${toArabicDigits(String(stalled.length))} رنّات واقفين محتاجين ضغطة`}>
              <span style={{ display: "grid", gap: 6 }}>
                {/* Every stalled run, not the first three: nine of them with three shown is a number
                    nobody can act on. */}
                {stalled.map((run) => (
                  <span key={run.run_id} style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                    <span>
                      {`فاضل ${toArabicDigits(String(remaining(run)))} مرحلة من ${toArabicDigits(String(run.stages_total))} — ابدأ من المرحلة ${toArabicDigits(String(resumeAt[run.run_id] ?? run.stages_total - run.stages_pending + 1))}`}
                    </span>
                    <Button kind="tertiary" size="sm" onClick={() => router.push(projects[run.run_id] ? `/run?id=${projects[run.run_id]}` : "/run")}>كمّلي من هنا</Button>
                  </span>
                ))}
              </span>
            </Banner>
          ) : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10, padding: "var(--space-2) 0" }}>
              <Skeleton width="38%" height={14} />
              <Skeleton height={52} />
              <Skeleton height={52} />
              <Skeleton height={52} />
            </div>
          ) : (
            <Table<Total & { id: string }>
              rows={tableRows}
              onRowClick={(run) => router.push(`/runs/${run.run_id}`)}
              empty={
                <EmptyState
                  art="generic"
                  title="مفيش رنّات لسه"
                  description="أول ما تشغّل مشروع، كل تشغيلة هتظهر هنا بحالتها ومراحلها والأرقام اللي القاعدة عدّتها."
                  action={<Button onClick={() => router.push("/projects")}>افتح المشاريع</Button>}
                />
              }
              columns={[
                {
                  key: "status",
                  label: "التشغيلة",
                  render: (run) => {
                    const projectId = projects[run.run_id] ?? "";
                    const title = (projectNames[projectId] ?? "").trim() || "مشروع من غير اسم";
                    return (
                      <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
                        <span style={{ fontSize: "var(--text-13)", fontWeight: 600, color: "var(--text-primary)", lineHeight: 1.6 }}>{title}</span>
                        <span style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                          <Badge tone={RUN_TONE[run.status] ?? "neutral"}>{RUN_STATUS[run.status] ?? "حالة مش معروفة"}</Badge>
                          {legacy.has(run.run_id) ? <Badge tone="error">تاريخ غير موثوق</Badge> : null}
                          <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{when(run.started_at)}</span>
                        </span>
                      </div>
                    );
                  },
                },
                {
                  key: "stages",
                  label: "المراحل",
                  render: (run) => (
                    <div style={{ display: "grid", gap: 4, minWidth: 0 }}>
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>
                        {`${toArabicDigits(String(run.stages_done))} من ${toArabicDigits(String(run.stages_total))} خلصت`}
                      </span>
                      <span style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                        {run.stages_needs_user > 0 ? <Badge tone="warning">{`${toArabicDigits(String(run.stages_needs_user))} محتاجة تدخلك`}</Badge> : null}
                        {run.stages_flagged > 0 ? <Badge tone="info">{`${toArabicDigits(String(run.stages_flagged))} بملاحظة`}</Badge> : null}
                        {run.stages_rejected > 0 ? <Badge tone="error">{`${toArabicDigits(String(run.stages_rejected))} مرفوضة`}</Badge> : null}
                        {run.stages_pending > 0 && run.status !== "done" ? <Badge tone="neutral">{`${toArabicDigits(String(run.stages_pending))} مستنية`}</Badge> : null}
                      </span>
                    </div>
                  ),
                },
                {
                  key: "started_at",
                  label: "بدأ",
                  width: 180,
                  render: (run) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{when(run.started_at)}</span>,
                },
                {
                  key: "tokens",
                  label: "التوكنز",
                  align: "end",
                  width: 150,
                  render: (run) => (
                    <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                      {`${toArabicDigits(String(run.tokens_in))} إدخال · ${toArabicDigits(String(run.tokens_out))} إخراج`}
                    </span>
                  ),
                },
                {
                  key: "open",
                  label: "",
                  align: "end",
                  width: 90,
                  render: (run) => (
                    <Button kind="tertiary" size="sm" onClick={() => router.push(`/runs/${run.run_id}`)}>افتح</Button>
                  ),
                },
              ]}
            />
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <Runs />;
}
