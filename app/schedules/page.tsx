"use client";
// The scheduler screen: what runs on its own, how often, when it is next due, and a way to run the
// due ones now. The arithmetic lives in lib/jobs/schedule.ts; this screen only shows and edits rows.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { chosenWorkspace, listWorkspaces, pickActive } from "@/lib/workspaces/active";
import { advance, type Cadence } from "@/lib/jobs/schedule";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton, Table } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { tickSummary } from "@/lib/jobs/tick-summary";
import { filterSchedules, statusCounts, type Status } from "@/lib/jobs/schedule-filter";
import { Confirm } from "@/components/ui/confirm";

type Row = {
  id: string;
  kind: string;
  cadence: Cadence;
  enabled: boolean;
  next_run_at: string;
  last_run_at: string | null;
  timezone: string;
};

const KINDS = [
  "weekly_optimization",
  "competitor_scan",
  "trend_scan",
  "brand_health",
  "campaign_audit",
  "analytics_refresh",
  "report_generation",
  "knowledge_sync",
];

// What each kind does, in the merchant's words. The row keeps its own key; only the screen reads this.
const KIND_LABEL: Record<string, string> = {
  weekly_optimization: "تحسين أسبوعي",
  competitor_scan: "مسح المنافسين",
  trend_scan: "مسح الترندات",
  brand_health: "صحة البراند",
  campaign_audit: "تدقيق الحملات",
  analytics_refresh: "تحديث التحليلات",
  report_generation: "توليد تقرير",
  knowledge_sync: "مزامنة المعرفة",
};

const CADENCES: Cadence[] = ["hourly", "daily", "weekly", "monthly"];

const CADENCE_LABEL: Record<string, string> = {
  hourly: "كل ساعة",
  daily: "كل يوم",
  weekly: "كل أسبوع",
  monthly: "كل شهر",
};

function when(value: string | null): string {
  return value ? new Date(value).toLocaleString("ar-EG-u-nu-latn") : "لسه ماجاش";
}

function SchedulesPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The row waiting for a confirmation, asked for in the app's own dialog.
  const [pending, setPending] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<{ kind: string; cadence: Cadence }>({ kind: KINDS[0]!, cadence: "weekly" });
  // Shopify's list shape: status tabs with their counts, a search box above them, and the list filtered by
  // both. A merchant with twenty schedules looks for one by name; without the tabs she reads the whole
  // list to find the paused ones.
  const [status, setStatus] = useState<Status>("all");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const read = await sb.from("schedules").select("id,kind,cadence,enabled,next_run_at,last_run_at,timezone").order("next_run_at", { ascending: true }).limit(100);
    if (read.error) setError(humanError(read.error));
    else setRows((read.data ?? []) as Row[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    setBusy(true);
    setError(null);
    setNote(null);
    const sb = supabase();
    const session = await sb.auth.getSession();
    const userId = session.data.session?.user.id ?? null;
    // The schedule belongs to the caller's workspace; the project is optional and left empty here.
    const { rows: workspaces, error: wsError } = await listWorkspaces(sb as unknown as Parameters<typeof listWorkspaces>[0]);
    const workspaceId = pickActive(workspaces, chosenWorkspace());
    if (wsError || !workspaceId) {
      setBusy(false);
      setError(wsError ?? "مفيش مساحة عمل مرتبطة بحسابك.");
      return;
    }
    const ws = { id: workspaceId, organization_id: workspaces.find((row) => row.id === workspaceId)?.organization_id ?? "" };
    const write = await sb
      .from("schedules")
      .insert({
        workspace_id: ws.id,
        organization_id: ws.organization_id,
        kind: draft.kind,
        cadence: draft.cadence,
        next_run_at: advance(new Date(), draft.cadence).toISOString(),
        created_by: userId,
      })
      // Read back: a refused insert answers with no error and no row, and the screen said «الجدول اتضاف»
      // over a schedule that will never run — the work it was supposed to do simply never happened.
      .select("id");
    setBusy(false);
    if (write.error) setError(humanWriteError(write.error));
    else if (!((write.data ?? []) as unknown[]).length) setError("الجدول ماضافش — مش من حقك تضيف جدول في مساحة العمل دي.");
    else {
      setNote("الجدول اتضاف.");
      void load();
    }
  };

  const toggle = async (row: Row) => {
    setError(null);
    const sb = supabase();
    // Read back, for the same reason: zero rows means the switch did not move, and «اتوقّف» over a
    // schedule that is still running is worse than an error — the merchant stops watching it.
    const write = await sb.from("schedules").update({ enabled: !row.enabled }).eq("id", row.id).select("id");
    if (write.error) setError(humanWriteError(write.error));
    else if (!((write.data ?? []) as unknown[]).length) setError("الجدول ماتغيّرش — مش من حقك تعدّله.");
    else {
      setNote(row.enabled ? "الجدول اتوقّف." : "الجدول اشتغل.");
      void load();
    }
  };

  /**
   * Removing a schedule added by mistake. The row is configuration and nothing points at it (`jobs` has no
   * schedule_id), so it goes: «وقّف» left it in the list for ever, and there was no way to say «مش عايزه».
   * The delete is asked for its rows back, because a refused delete answers with no error and no row — the
   * screen would say «اتشال» over a schedule that is still going to run.
   */
  const remove = async (row: Row) => {
    setBusy(true);
    setError(null);
    setNote(null);
    const gone = await supabase().from("schedules").delete().eq("id", row.id).select("id");
    setBusy(false);
    if (gone.error) setError(humanWriteError(gone.error));
    else if (!((gone.data ?? []) as unknown[]).length) {
      setError("الجدول متمسحش — يا إما مش من حقك تمسحه، أو اتشال قبل كده. جرّب تاني، ولو فضل ظاهر قوللنا.");
    } else {
      setNote("الجدول اتشال — مش هيتنفّذ تاني.");
      void load();
    }
  };

  const tick = async () => {
    setBusy(true);
    setError(null);
    const sb = supabase();
    const session = await sb.auth.getSession();
    const token = session.data.session?.access_token ?? "";
    const response = await fetch("/api/schedules/tick", { method: "POST", headers: { Authorization: `Bearer ${token}` } });
    const body = (await response.json().catch(() => ({}))) as Parameters<typeof tickSummary>[0];
    setBusy(false);
    // The sentence comes from what the response says happened: `due: 0` is «مفيش مستحق», not «اتنفّذ».
    const note = tickSummary(body, response.ok);
    setNote(note.text);
    if (note.tone === "error") setError(note.text);
    void load();
  };

  const enabled = rows.filter((row) => row.enabled).length;
  const counts = statusCounts(rows);
  const shown = filterSchedules(rows, status, query, (kind) => KIND_LABEL[kind] ?? kind);
  const TABS: { key: Status; label: string; count: number }[] = [
    { key: "all", label: "الكل", count: counts.all },
    { key: "on", label: "شغّال", count: counts.on },
    { key: "off", label: "موقوف", count: counts.off },
  ];

  return (
    <AuthGuard>
      <Shell title="المجدول">
        <PageHeader
          eyebrow="التشغيل"
          title="المجدول"
          description="اللي بيشتغل لوحده: كل جدول بيقول إيه اللي بيتنفّذ، وكل قد إيه، وإمتى الجاي. واللي وقته جاي بيتنفّذ بضغطة واحدة."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{toArabicDigits(String(rows.length))} جدول</Badge>}
              {loading ? null : <Badge tone={enabled ? "success" : "neutral"}>{toArabicDigits(String(enabled))} شغّال</Badge>}
              <Button kind="secondary" onClick={() => void load()} loading={loading}>حدّث</Button>
              <Button onClick={() => void tick()} loading={busy}>نفّذ المستحق دلوقتي</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}
          {note ? <Banner tone="success">{note}</Banner> : null}

          <Card title="جدول جديد" description="الجدول بيحوّل نفسه لشغلانة في الطابور لما ييجي وقته.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end" }}>
              <Select
                label="إيه اللي يتنفّذ"
                value={draft.kind}
                onChange={(next) => setDraft((current) => ({ ...current, kind: next }))}
                options={KINDS.map((kind) => ({ value: kind, label: KIND_LABEL[kind] ?? kind }))}
              />
              <Select
                label="كل قد إيه"
                value={draft.cadence}
                onChange={(next) => setDraft((current) => ({ ...current, cadence: next as Cadence }))}
                options={CADENCES.map((cadence) => ({ value: cadence, label: CADENCE_LABEL[cadence] ?? cadence }))}
              />
              <Button onClick={() => void add()} loading={busy} full>ضيف الجدول</Button>
            </div>
          </Card>

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={52} />
              <Skeleton height={52} />
            </div>
          ) : (
            <Card
              title="الجداول"
              description="كل جدول بيقول إيه اللي بيتنفّذ، وإمتى الجاي. الأزرار على السطر بتوقّف الجدول أو تشيله."
            >
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
                {TABS.map((tab) => (
                  <Button
                    key={tab.key}
                    kind={status === tab.key ? "primary" : "tertiary"}
                    size="sm"
                    onClick={() => setStatus(tab.key)}
                  >
                    {tab.label} ({toArabicDigits(String(tab.count))})
                  </Button>
                ))}
                <div style={{ minWidth: 200, flex: "1 1 200px" }}>
                  <Input label="بحث" value={query} onChange={setQuery} placeholder="اسم الشغلانة" />
                </div>
              </div>
            <Table<Row>
              rows={shown}
              empty={
                rows.length && !shown.length ? (
                  <EmptyState
                    art="generic"
                    title="مفيش جدول مطابق"
                    description="مفيش جدول بالاسم ده في التاب اللي مختار. جرّب تاب «الكل» أو امسح البحث."
                  />
                ) : (
                <EmptyState
                  art="generic"
                  title="مفيش جداول لسه"
                  description="ضيف جدول من فوق: اختار الشغلانة وكل قد إيه، وهو هيدخل الطابور لوحده في وقته."
                />
                )
              }
              columns={[
                {
                  key: "kind",
                  label: "الشغلانة",
                  render: (row) => (
                    <div style={{ display: "grid", gap: 2, minWidth: 0 }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{KIND_LABEL[row.kind] ?? "شغلانة"}</strong>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{CADENCE_LABEL[row.cadence] ?? row.cadence}</span>
                    </div>
                  ),
                },
                {
                  key: "next_run_at",
                  label: "الجاي",
                  width: 190,
                  render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{when(row.next_run_at)}</span>,
                },
                {
                  key: "last_run_at",
                  label: "آخر تشغيل",
                  width: 190,
                  render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>{when(row.last_run_at)}</span>,
                },
                {
                  key: "enabled",
                  label: "الحالة",
                  width: 120,
                  render: (row) => <Badge tone={row.enabled ? "success" : "neutral"}>{row.enabled ? "شغّال" : "موقوف"}</Badge>,
                },
                {
                  key: "toggle",
                  label: "",
                  align: "end",
                  width: 170,
                  render: (row) => (
                    <span style={{ display: "inline-flex", gap: 6, justifyContent: "flex-end" }}>
                      <Button kind="tertiary" size="sm" onClick={() => void toggle(row)}>
                        {row.enabled ? "وقّف" : "شغّل"}
                      </Button>
                      <Button
                        kind="tertiary"
                        size="sm"
                        loading={busy}
                        onClick={() => setPending(row)}
                      >
                        امسح
                      </Button>
                    </span>
                  ),
                },
              ]}
            />
            </Card>
          )}

          <Card title="التشغيل التلقائي" description="إيه اللي لسه ناقص عشان الجداول تنفّذ نفسها من غير ضغطة.">
            <p style={{ margin: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.75 }}>
              التنفيذ التلقائي محتاج مؤقّت بينده على التشغيل كل فترة. لحد ما ده يتظبط، زرار «نفّذ المستحق دلوقتي» بيعمل نفس الشغل،
              والجداول اللي وقتها جاي بتتنفّذ كلها مع بعض.
            </p>
          </Card>
        </div>
        <Confirm
          open={pending !== null}
          title="مسح الجدول"
          body="الجدول ده هيتشال خالص من القايمة — مش هيتنفّذ تاني. الشغل اللي اتعمل قبله بيفضل زي ما هو."
          busy={busy}
          onCancel={() => setPending(null)}
          onConfirm={() => {
            const target = pending;
            setPending(null);
            if (target) void remove(target);
          }}
        />
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <SchedulesPage />;
}
