"use client";
// Benchmark cases: what a good answer must contain, and what the last run scored.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { sentence } from "@/lib/ui/messages";
import { Badge, Banner, Button, Card, EmptyState, Field, Input, PageHeader, Select, Skeleton, Table, Textarea } from "@/components/ui/kit";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type Case = { id: string; kind: string; name: string; input: string; expectations: unknown };
type Run = { case_id: string; score: number | null; passed: boolean | null; created_at: string };

const KINDS: Array<[string, string]> = [
  ["research", "بحث"], ["copywriting", "كوبي"], ["media_buying", "ميديا بايينج"], ["brand", "براند"],
  ["positioning", "تموضع"], ["messaging", "رسائل"], ["offers", "عروض"], ["analytics", "تحليلات"],
];

function kindLabel(kind: string): string {
  return KINDS.find(([value]) => value === kind)?.[1] ?? "نوع تاني";
}

const checkRow = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  minHeight: 40,
  fontSize: "var(--text-13)",
  color: "var(--text-primary)",
} as const;

function Benchmarks() {
  const [cases, setCases] = useState<Case[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState({ kind: "copywriting", name: "", input: "", contains: "", tagged: true, noMsa: true });

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const [cRes, rRes] = await Promise.all([
      sb.from("benchmark_cases").select("id,kind,name,input,expectations").order("created_at", { ascending: false }).limit(50),
      sb.from("benchmark_runs").select("case_id,score,passed,created_at").order("created_at", { ascending: false }).limit(100),
    ]);
    if (cRes.error) setError(humanError(cRes.error)); else setCases((cRes.data ?? []) as Case[]);
    if (rRes.error) setError(humanError(rRes.error)); else setRuns((rRes.data ?? []) as Run[]);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function addCase() {
    if (!draft.name.trim() || !draft.input.trim()) { setError("الحالة محتاجة اسم ومدخل."); return; }
    setBusy("add"); setError(null);
    const sb = supabase();
    const { data: session } = await sb.auth.getSession();
    const { id: workspaceId } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
    const org = await sb.from("organizations").select("id").limit(1).maybeSingle();
    const expectations: Array<Record<string, unknown>> = [];
    if (draft.contains.trim()) expectations.push({ kind: "contains", value: draft.contains.trim() });
    if (draft.tagged) expectations.push({ kind: "tagged" });
    if (draft.noMsa) expectations.push({ kind: "no_msa" });
    // Read back: a refused insert answers with no rows and no error, and the form cleared itself as if the
    // case had been added.
    const { data: written, error: writeError } = await sb.from("benchmark_cases").insert({
      workspace_id: workspaceId ?? "",
      organization_id: (org.data as { id?: string } | null)?.id ?? "",
      kind: draft.kind,
      name: draft.name.trim(),
      input: draft.input.trim(),
      expectations,
      created_by: session.session?.user.id ?? null,
    }).select("id");
    if (writeError) setError(humanWriteError(writeError));
    else if (!((written ?? []) as unknown[]).length) setError("الحالة ماتضافتش — مفيش صف رجع من القاعدة. يا إما مش من حقك تضيف حالة، يا إما البيانات مرفوضة.");
    else { setDraft({ ...draft, name: "", input: "", contains: "" }); await load(); }
    setBusy(null);
  }

  async function runCase(id: string) {
    setBusy(id); setError(null); setResult(null);
    try {
      const sb = supabase();
      const { data } = await sb.auth.getSession();
      const token = data.session?.access_token;
      if (!token) { setError("لازم تسجل دخول الأول."); return; }
      const res = await fetch("/api/benchmark/run", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify({ caseId: id }) });
      const body = (await res.json()) as { ok?: boolean; score?: { score: number; passed: boolean; checks: Array<{ expectation: string; ok: boolean; detail: string }> }; previous?: number | null; message?: string; code?: string };
      if (!res.ok || !body.ok) { setError(sentence(body.code, body.message)); return; }
      const s = body.score!;
      setResult(`الدرجة ${toArabicDigits(String(s.score))}% · ${s.passed ? "عدّى" : "وقع"} · قبل كده: ${body.previous === null || body.previous === undefined ? "أول مرة" : `${toArabicDigits(String(body.previous))}%`} · ${s.checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.expectation}`).join(" · ")}`);
      await load();
    } catch (thrown) {
      // الشبكة المقطوعة بترمي قبل ما الرد يرجع، ومن غير `catch` الزرار بيسكت: الدرجة ماجاتش ومفيش كلمة.
      setError(`التشغيل مامشيش — ${humanWriteError(thrown, "جرّب تاني.")}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <AuthGuard>
      <Shell title="البنشمارك">
        <PageHeader
          eyebrow="التشغيل"
          title="البنشمارك"
          description="كل حالة بتقول إيه اللي لازم يكون في الإجابة الكويسة، وآخر تشغيل جاب كام. الدرجة بتتحسب من الشروط اللي انت كتبتها، مش من رأي."
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{toArabicDigits(String(cases.length))} حالة</Badge>}
              <Button kind="secondary" onClick={() => void load()} loading={loading}>حدّث</Button>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
          {result ? <Banner tone="success" title="نتيجة التشغيل">{result}</Banner> : null}

          <Card title="حالة جديدة" description="اكتب الحالة والشروط اللي لازم تتحقق، وبعدها شغّلها على أي مشروع.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "start" }}>
              <Select label="النوع" value={draft.kind} onChange={(next) => setDraft({ ...draft, kind: next })} options={KINDS.map(([value, label]) => ({ value, label }))} />
              <Input label="اسم الحالة" value={draft.name} onChange={(next) => setDraft({ ...draft, name: next })} placeholder="مثال: كوبي عنوان المنتج" required />
              <Input label="لازم يحتوي على" value={draft.contains} onChange={(next) => setDraft({ ...draft, contains: next })} placeholder="مثال: 699" help="سيبه فاضي لو مش لازم." />
            </div>

            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", marginTop: "var(--space-3)" }}>
              <Field label="شروط إضافية">
                <div style={{ display: "grid", gap: 4 }}>
                  <label style={checkRow}>
                    <input type="checkbox" checked={draft.tagged} onChange={(event) => setDraft({ ...draft, tagged: event.target.checked })} />
                    الإجابة لازم تحمل وسم مصدر
                  </label>
                  <label style={checkRow}>
                    <input type="checkbox" checked={draft.noMsa} onChange={(event) => setDraft({ ...draft, noMsa: event.target.checked })} />
                    الإجابة بلا فصحى
                  </label>
                </div>
              </Field>
            </div>

            <div style={{ marginTop: "var(--space-3)" }}>
              <Textarea label="المدخل" value={draft.input} onChange={(next) => setDraft({ ...draft, input: next })} rows={4} placeholder="اكتب 3 إعلانات للمنتج بالعامية المصرية…" required />
            </div>

            <div style={{ marginTop: "var(--space-4)" }}>
              <Button onClick={() => void addCase()} loading={busy === "add"}>ضيف الحالة</Button>
            </div>
          </Card>

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={52} />
              <Skeleton height={52} />
            </div>
          ) : (
            <Table<Case>
              rows={cases}
              empty={
                <EmptyState
                  art="generic"
                  title="مفيش حالات لسه"
                  description="ضيف حالة من فوق: اسم، مدخل، والشروط اللي لازم تتحقق في الإجابة. بعدها شغّلها وقارن الدرجات."
                />
              }
              columns={[
                {
                  key: "name",
                  label: "الحالة",
                  render: (row) => (
                    <div style={{ display: "grid", gap: 3, minWidth: 0 }}>
                      <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{row.name}</strong>
                      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.6 }}>{row.input.slice(0, 120)}</span>
                    </div>
                  ),
                },
                {
                  key: "kind",
                  label: "النوع",
                  width: 130,
                  render: (row) => <span style={{ fontSize: "var(--text-13)", color: "var(--text-secondary)" }}>{kindLabel(row.kind)}</span>,
                },
                {
                  key: "score",
                  label: "آخر درجة",
                  width: 150,
                  render: (row) => {
                    const last = runs.find((run) => run.case_id === row.id);
                    if (!last) return <Badge tone="neutral">لسه ما اتجربتش</Badge>;
                    const tone = last.passed ? "success" : "error";
                    return <Badge tone={tone}>{`${toArabicDigits(String(last.score ?? 0))}%`}</Badge>;
                  },
                },
                {
                  key: "run",
                  label: "",
                  align: "end",
                  width: 140,
                  render: (row) => (
                    <Button kind="secondary" size="sm" loading={busy === row.id} disabled={busy !== null && busy !== row.id} onClick={() => void runCase(row.id)}>
                      شغّل الحالة
                    </Button>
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
  return <AuthGuard><Benchmarks /></AuthGuard>;
}
