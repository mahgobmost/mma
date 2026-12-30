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

  async function generate() {
    const want = Math.max(1, Math.floor(Number(count) || 1));
    setBusy(true); setError(null); setNote(null);
    try {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/copy", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ projectId, count: want }) });
      const body = (await res.json()) as { ok?: boolean; code?: string; message?: string; requested?: number; generated?: number; failed?: number; duplicates_dropped?: number; remaining?: number; total_stored?: number | null; warnings?: string[] };
      if (!res.ok || !body.ok) { setError(sentence(body.code, body.message)); return; }
      const parts = [
        `طلبت ${toArabicDigits(String(body.requested ?? want))}`,
        `اتولد ${toArabicDigits(String(body.generated ?? 0))}`,
        `مكرر اتشال ${toArabicDigits(String(body.duplicates_dropped ?? 0))}`,
        `فشل ${toArabicDigits(String(body.failed ?? 0))}`,
      ];
      if (body.remaining) parts.push(`الباقي ${toArabicDigits(String(body.remaining))} — اضغط تاني`);
      if (body.total_stored != null) parts.push(`المخزون كله ${toArabicDigits(String(body.total_stored))}`);
      if ((body.warnings ?? []).length) parts.push(`تحذيرات: ${(body.warnings ?? []).join(" · ")}`);
      setNote(parts.join(" · "));
      await load();
    } finally {
      setBusy(false);
    }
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
