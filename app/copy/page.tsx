"use client";
// The copies that were generated, as rows: what each one promises and which rule it broke.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { ProjectPicker } from "@/components/project-picker";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { supabase } from "@/lib/supabase";
import { sentence } from "@/lib/ui/messages";
import { humanError } from "@/lib/ui/error-text";

type Row = { id: string; hook: string; body: string; cta: string; core_promise: string | null; violations: string[]; channel: string; created_at: string; framework?: string | null; angle?: string | null; hook_type?: string | null };

function Copies() {
  const [rows, setRows] = useState<Row[]>([]);
  const [count, setCount] = useState("10");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [job, setJob] = useState<{ id: string; want: number; done: number; status: string; lastError: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const projectId = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") ?? "" : "";

  const load = useCallback(async () => {
    // No id is not an error: it is the rail opening the screen. The picker below is the way in.
    if (!projectId) return;
    setLoading(true);
    const { data, error: readError } = await supabase()
      .from("copy_drafts")
      .select("id,hook,body,cta,core_promise,violations,channel,created_at,framework,angle,hook_type")
      .eq("project_id", projectId)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (readError) { setError(humanError(readError)); setLoading(false); return; }
    setRows((data ?? []) as Row[]);
    setLoading(false);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  // One press hands the batch to the queue and then follows it. The row in `jobs` holds the target and
  // the progress, so closing the tab pauses the batch instead of losing it: reopening this screen finds
  // the job and continues from the last stored copy. Nothing is written twice — the copy route drops
  // duplicates — which is what makes a repeated step safe.
  type Job = { id: string; want: number; done: number; status: "queued" | "running" | "done" | "failed" | "canceled"; lastError: string | null };

  async function tokenNow(): Promise<string | null> {
    const { data } = await supabase().auth.getSession();
    return data.session?.access_token ?? null;
  }

  async function followJob(initial: Job) {
    let job = initial;
    setJob(job);
    let guard = 0;
    while (job.status === "running" || job.status === "queued") {
      guard += 1;
      if (guard > 60) break;
      setProgress(`بيولّد… ${toArabicDigits(String(job.done))} من ${toArabicDigits(String(job.want))}`);
      const token = await tokenNow();
      if (!token) { setError("لازم تسجل دخول الأول."); break; }
      // The copies are written by this screen's own call to /api/copy — a Worker cannot fetch its own
      // hostname — and the queue row records what landed, so the batch resumes from there.
      const ask = Math.min(4, Math.max(1, job.want - job.done));
      const res = await fetch("/api/copy", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId, count: ask }) });
      const text = await res.text();
      type StepAnswer = { ok?: boolean; code?: string; message?: string; generated?: number };
      let answer: StepAnswer | null = null;
      try { answer = JSON.parse(text) as StepAnswer; } catch { answer = null; }
      const quota = /quota|limit|rate|exceed/i.test(`${answer?.code ?? ""} ${answer?.message ?? ""}`);
      if (!answer || answer.ok !== true) {
        // The platform answers 503 under load. Six tries with a growing pause is a batch that waits the
        // pressure out; three quick tries was a batch that gave up in eight seconds.
        if (guard <= 6) await new Promise((resolve) => setTimeout(resolve, Math.min(12000, 3000 * guard)));
        if (guard > 6) {
          const stop = quota ? `الحصة خلصت — ${answer?.message ?? "الموديل مش متاح دلوقتي"}. اللي اتخزن محفوظ.` : `مقدرناش نكمل (${res.status}) — اللي اتخزن محفوظ.`;
          await fetch("/api/copy/job", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId, error: stop }) });
          setError(stop);
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 3000));
        continue;
      }
      const recordRes = await fetch("/api/copy/job", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId, record: { generated: answer.generated ?? 0 } }) });
      const recordText = await recordRes.text();
      let body: { ok?: boolean; job?: Job } | null = null;
      try { body = JSON.parse(recordText) as { ok?: boolean; job?: Job }; } catch { body = null; }
      if (!body?.ok || !body.job) {
        if (guard > 5) { setError(`مقدرناش نسجل التقدّم (${recordRes.status}) — اللي اتخزن محفوظ.`); break; }
        continue;
      }
      job = body.job;
      setJob(job);
    }
    setProgress(null);
    await load();
    if (job.status === "done") {
      setNote(`خلص ${toArabicDigits(String(job.done))} من ${toArabicDigits(String(job.want))} — الملف جاهز للتنزيل.`);
    } else if (job.status === "failed") {
      // A stopped batch is not a moving one: two banners saying opposite things is how a person stops
      // trusting both. The failure line is the only line, and it says what survived.
      setNote(null);
      setError(`${job.lastError ?? "الدفعة وقفت."} — اتخزن ${toArabicDigits(String(job.done))} من ${toArabicDigits(String(job.want))}. اضغط «ولّد دفعة جديدة» تكمّل من هنا.`);
    } else {
      setNote(`الدفعة ماشية: ${toArabicDigits(String(job.done))} من ${toArabicDigits(String(job.want))} — كمّلي من نفس الزرار.`);
    }
  }

  async function generate() {
    const want = Math.max(1, Math.floor(Number(count) || 1));
    setBusy(true); setError(null); setNote(null); setProgress(null);
    try {
      const token = await tokenNow();
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/copy/job", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId, want }) });
      const body = (await res.json()) as { ok?: boolean; job?: Job; code?: string; message?: string };
      if (!res.ok || !body.ok || !body.job) {
        setError(humanError(body.message, "الطابور مش متاح دلوقتي — جرّب تاني."));
        return;
      }
      await followJob(body.job);
    } catch (failure) {
      setError(humanError(failure, "النداء وقف — مفيش رد من السيرفر."));
    } finally {
      setProgress(null);
      setBusy(false);
    }
  }

  // Opening the screen finds the batch it left behind and continues it.
  useEffect(() => {
    if (!projectId) return;
    void (async () => {
      const token = await tokenNow();
      if (!token) return;
      const res = await fetch(`/api/copy/job?projectId=${encodeURIComponent(projectId)}`, { headers: { authorization: `Bearer ${token}` } });
      const body = (await res.json()) as { ok?: boolean; job?: Job } | null;
      if (body && body.ok && body.job) {
        setJob(body.job);
        if (body.job.status === "running" && body.job.done < body.job.want) void followJob(body.job);
      }
    })().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  /** The batch as a file she can send: one copy per block, with its promise and the rule it broke. */
  function download() {
    const lines = rows.map((row, index) => {
      const head = `## ${index + 1}. ${row.hook ?? ""}`;
      const body = row.body ? `\n${row.body}` : "";
      const cta = row.cta ? `\n**${row.cta}**` : "";
      const promise = row.core_promise ? `\n\n_الوعد:_ ${row.core_promise}` : "";
      const channel = row.channel ? ` · ${row.channel}` : "";
      const broke = (row.violations ?? []).length ? `\n\n_مخالفات:_ ${(row.violations ?? []).join(" · ")}` : "";
      return `${head}${channel}${body}${cta}${promise}${broke}`;
    });
    const file = `# الكوبيز — ${rows.length}\n\n${lines.join("\n\n")}\n`;
    const blob = new Blob([file], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `copies-${rows.length}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  const clean = rows.filter((r) => (r.violations ?? []).length === 0).length;
  const promises = new Set(rows.map((r) => r.core_promise ?? ""));

  return (
    <AuthGuard>
      <Shell title="الكوبيز">
        <PageHeader
          eyebrow="البراند"
          title="الكوبيز"
          description="كل كوبي اتولد: الوعد اللي بيقول عليه، والقاعدة اللي كسرها لو كسر واحدة."
          actions={
            rows.length ? (
              <>
                {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(rows.length))} كوبي`}</Badge>}
                {loading ? null : <Badge tone="success">{`${toArabicDigits(String(clean))} عدّوا الفحوص`}</Badge>}
                {rows.length - clean > 0 ? <Badge tone="warning">{`${toArabicDigits(String(rows.length - clean))} فيهم مخالفة`}</Badge> : null}
              </>
            ) : null
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {!projectId ? (
            <Card>
              <ProjectPicker basePath="/copy" title="الكوبيز" description="الكوبي بيتكتب لمشروع واحد. اختار المشروع." />
            </Card>
          ) : null}
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
          {note ? <Banner tone="success">{note}</Banner> : null}
          {progress ? <Banner tone="info">{progress}</Banner> : null}

          {projectId ? (
            <Card title="ولّد دفعة جديدة" description="مفيش سقف — اكتب أي عدد، وكل كوبي بيتولد من جديد بزاوية وجمهور ونوع هوك مختلفين.">
              <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", alignItems: "end", minWidth: 0 }}>
                <Input label="عدد الكوبيز" value={count} onChange={(next) => setCount(next.replace(/[^0-9]/g, ""))} placeholder="١٠" />
                <Button onClick={() => void generate()} loading={busy}>{busy ? "بيولّد…" : "ولّد دفعة جديدة"}</Button>
              </div>
            </Card>
          ) : null}

          {projectId ? (
            <Card
              title="الكوبيز المتخزنة"
              actions={rows.length ? <Button kind="secondary" size="sm" onClick={download}>{`تنزيل ${toArabicDigits(String(rows.length))} كوبي`}</Button> : undefined}
              description={
                rows.length
                  ? `${toArabicDigits(String(rows.length))} كوبي · ${toArabicDigits(String(clean))} عدّوا كل الفحوص · ${promises.size === 1 ? `${toArabicDigits(String(rows.length))} على وعد واحد` : `${toArabicDigits(String(promises.size))} وعود مختلفة`}`
                  : "لسه مفيش كوبيز متخزنة للمشروع ده."
              }
            >
              {loading ? (
                <div style={{ display: "grid", gap: 10 }}>
                  <Skeleton height={90} />
                  <Skeleton height={90} />
                </div>
              ) : rows.length === 0 ? (
                <EmptyState art="generic" title="مفيش كوبيز متخزنة" description="اضغط «ولّد دفعة جديدة» فوق، وكل كوبي هيظهر هنا بوعده وبفحوصه." />
              ) : (
                <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                  {rows.map((row, i) => (
                    <div key={row.id} style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                          {loading ? null : <Badge tone="neutral">{`#${toArabicDigits(String(rows.length - i))}`}</Badge>}
                          <Badge tone="info">{row.channel}</Badge>
                          {row.framework ? <Badge tone="neutral">{`${row.framework} × ${row.angle ?? "—"} × ${row.hook_type ?? "—"}`}</Badge> : null}
                        </div>
                        {(row.violations ?? []).length === 0 ? (
                          <Badge tone="success">نضيف</Badge>
                        ) : (
                          <Badge tone="warning">{(row.violations ?? []).join(" · ")}</Badge>
                        )}
                      </div>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)", lineHeight: 1.8 }}>{toArabicDigits(row.hook)}</strong>
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)", lineHeight: 1.9 }}>{toArabicDigits(row.body)}</span>
                      <span style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{toArabicDigits(row.cta)}</span>
                      {row.core_promise ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>{`الوعد: ${toArabicDigits(row.core_promise)}`}</span> : null}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          ) : null}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AuthGuard><Copies /></AuthGuard>;
}
