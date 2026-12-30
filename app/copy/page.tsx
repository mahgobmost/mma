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

type Row = { id: string; hook: string; body: string; cta: string; core_promise: string | null; violations: string[]; channel: string; created_at: string; framework?: string | null; angle?: string | null; hook_type?: string | null };

function Copies() {
  const [rows, setRows] = useState<Row[]>([]);
  const [count, setCount] = useState("10");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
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
    if (readError) { setError(readError.message); setLoading(false); return; }
    setRows((data ?? []) as Row[]);
    setLoading(false);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  // One press writes the whole batch. The route works in windows (about ten copies inside its time
  // budget and then answers with `remaining`), so the screen keeps asking until the number she typed
  // is stored — «اضغط تاني» was the screen handing its own job back to her.
  async function generate() {
    const want = Math.max(1, Math.floor(Number(count) || 1));
    setBusy(true); setError(null); setNote(null); setProgress(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      let stored = 0;
      let written = 0;
      let dropped = 0;
      let failed = 0;
      const warnings: string[] = [];
      let rounds = 0;
      let emptyRounds = 0;
      // A ceiling on rounds so a model that keeps failing cannot spin here for ever.
      while (stored < want && rounds < Math.ceil(want / 5) + 4) {
        rounds += 1;
        setProgress(`بيولّد… ${toArabicDigits(String(stored))} من ${toArabicDigits(String(want))}`);
        const ask = Math.min(10, want - stored);
        // The platform starts answering 503 after a few back-to-back rounds (measured: rounds 5-10 of a
        // hundred-copy request). A short pause between rounds keeps the batch inside the limit, and the
        // pause is visible as progress rather than a frozen button.
        if (rounds > 1) await new Promise((resolve) => setTimeout(resolve, 2500));
        const res = await fetch("/api/copy", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId, count: ask }) });
        // A deploy in flight answers with an HTML error page, not JSON. Parsing it threw and the whole
        // batch died on a page that said nothing; a round like that is a round to retry.
        const raw = await res.text();
        let body: { ok?: boolean; code?: string; message?: string; requested?: number; generated?: number; failed?: number; duplicates_dropped?: number; remaining?: number; total_stored?: number | null; warnings?: string[] };
        try {
          body = JSON.parse(raw) as typeof body;
        } catch {
          if (emptyRounds < 2) { emptyRounds += 1; continue; }
          setError(`السيرفر مش بيرد صح (${res.status}) — غالبًا ضغط على التوليد. اللي اتخزن محفوظ؛ جرّب تكملة الباقي بعد شوية.`);
          setProgress(null);
          break;
        }
        if (!res.ok || !body.ok) {
          // A round that writes nothing is not the end of the batch: the model sometimes answers with
          // an empty shape, and one empty round used to stop a hundred-copy request at ten. Quota and
          // refusals are different — those stop it and say why.
          const quota = /quota|limit|rate/i.test(`${body.code ?? ""} ${body.message ?? ""}`);
          if (!quota && emptyRounds < 2) {
            emptyRounds += 1;
            continue;
          }
          setError(sentence(body.code, body.message));
          setProgress(null);
          break;
        }
        stored += body.generated ?? 0;
        written += body.generated ?? 0;
        dropped += body.duplicates_dropped ?? 0;
        failed += body.failed ?? 0;
        for (const warning of body.warnings ?? []) if (!warnings.includes(warning)) warnings.push(warning);
        if ((body.generated ?? 0) === 0) break;
      }
      setProgress(null);
      const parts = [
        `طلبت ${toArabicDigits(String(want))}`,
        `اتخزن ${toArabicDigits(String(stored))}`,
        `مكرر اتشال ${toArabicDigits(String(dropped))}`,
        `فشل ${toArabicDigits(String(failed))}`,
      ];
      if (stored < want) parts.push(`وقف عند ${toArabicDigits(String(stored))} — جرّب تاني لتكملة الباقي`);
      if (warnings.length) parts.push(`تحذيرات: ${warnings.join(" · ")}`);
      setNote(parts.join(" · "));
      await load();
    } catch (failure) {
      setProgress(null);
      setError(failure instanceof Error ? `النداء وقف: ${failure.message}` : "النداء وقف — مفيش رد من السيرفر.");
    } finally {
      setBusy(false);
    }
  }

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
                <Badge tone="neutral">{`${toArabicDigits(String(rows.length))} كوبي`}</Badge>
                <Badge tone="success">{`${toArabicDigits(String(clean))} عدّوا الفحوص`}</Badge>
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
                          <Badge tone="neutral">{`#${toArabicDigits(String(rows.length - i))}`}</Badge>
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
