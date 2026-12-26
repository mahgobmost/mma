"use client";
// Benchmark cases: what a good answer must contain, and what the last run scored.
import { useCallback, useEffect, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { activeWorkspaceId } from "@/lib/workspaces/active";
import { sentence } from "@/lib/ui/messages";

type Case = { id: string; kind: string; name: string; input: string; expectations: unknown };
type Run = { case_id: string; score: number | null; passed: boolean | null; created_at: string };

const KINDS: Array<[string, string]> = [
  ["research", "بحث"], ["copywriting", "كوبي"], ["media_buying", "ميديا بايينج"], ["brand", "براند"],
  ["positioning", "تموضع"], ["messaging", "رسائل"], ["offers", "عروض"], ["analytics", "تحليلات"],
];

function Benchmarks() {
  const [cases, setCases] = useState<Case[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [draft, setDraft] = useState({ kind: "copywriting", name: "", input: "", contains: "", tagged: true, noMsa: true });

  const load = useCallback(async () => {
    const sb = supabase();
    const [cRes, rRes] = await Promise.all([
      sb.from("benchmark_cases").select("id,kind,name,input,expectations").order("created_at", { ascending: false }).limit(50),
      sb.from("benchmark_runs").select("case_id,score,passed,created_at").order("created_at", { ascending: false }).limit(100),
    ]);
    if (cRes.error) setError(cRes.error.message); else setCases((cRes.data ?? []) as Case[]);
    if (rRes.error) setError(rRes.error.message); else setRuns((rRes.data ?? []) as Run[]);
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
    const { error: writeError } = await sb.from("benchmark_cases").insert({
      workspace_id: workspaceId ?? "",
      organization_id: (org.data as { id?: string } | null)?.id ?? "",
      kind: draft.kind,
      name: draft.name.trim(),
      input: draft.input.trim(),
      expectations,
      created_by: session.session?.user.id ?? null,
    });
    if (writeError) setError(writeError.message);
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
      setResult(`الدرجة ${s.score}% · ${s.passed ? "عدّى" : "وقع"} · قبل كده: ${body.previous ?? "أول مرة"} · ${s.checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.expectation}`).join(" · ")}`);
      await load();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Shell title="البنشمارك">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {result && <p className="mb-4 border border-line px-3 py-2 text-xs">{result}</p>}

      <section className="mb-6 border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">حالة جديدة</h2>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs">النوع
            <select className="mt-1 border border-line px-2 py-1" value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value })}>
              {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="min-w-[180px] flex-1 text-xs">الاسم
            <input className="mt-1 w-full border border-line px-2 py-1" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="كوبي ساعة T Ultra" />
          </label>
          <label className="text-xs">لازم يحتوي على
            <input className="mt-1 w-32 border border-line px-2 py-1" value={draft.contains} onChange={(e) => setDraft({ ...draft, contains: e.target.value })} placeholder="٦٩٩" />
          </label>
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={draft.tagged} onChange={(e) => setDraft({ ...draft, tagged: e.target.checked })} /> وسم مصدر</label>
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={draft.noMsa} onChange={(e) => setDraft({ ...draft, noMsa: e.target.checked })} /> بلا فصحى</label>
        </div>
        <label className="mt-2 block text-xs">المدخل (البرومت)
          <textarea className="mt-1 h-20 w-full border border-line px-2 py-1" value={draft.input} onChange={(e) => setDraft({ ...draft, input: e.target.value })} placeholder="اكتب ٣ إعلانات لساعة T Ultra بالعامية المصرية…" />
        </label>
        <button onClick={addCase} disabled={busy !== null} className="btn btn-primary mt-2">ضيف الحالة</button>
      </section>

      <section className="border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">الحالات ({cases.length})</h2>
        {cases.length === 0 && <p className="text-xs text-muted">مفيش حالات. ضيف واحدة فوق.</p>}
        <div className="space-y-2">
          {cases.map((c) => {
            const last = runs.find((r) => r.case_id === c.id);
            return (
              <article key={c.id} className="border border-line px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">{c.name}</h3>
                  <span className="text-xs text-muted">{KINDS.find(([v]) => v === c.kind)?.[1] ?? c.kind}{last ? ` · آخر درجة ${last.score}%` : " · لسه ما اتجربتش"}</span>
                </div>
                <p className="mt-1 text-xs text-muted">{c.input.slice(0, 160)}</p>
                <button onClick={() => runCase(c.id)} disabled={busy !== null} className="btn mt-2">{busy === c.id ? "بيجري…" : "شغّل الحالة"}</button>
              </article>
            );
          })}
        </div>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Benchmarks /></AuthGuard>;
}
