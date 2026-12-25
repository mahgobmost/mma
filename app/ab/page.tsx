"use client";
// A/B: an experiment, its variants, and a verdict only when the numbers carry it.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { MIN_IMPRESSIONS_PER_VARIANT, scoreExperiment, type Variant } from "@/lib/ab/score";

type Experiment = { id: string; project_id: string; name: string; hypothesis: string | null; status: string; winner_label: string | null; created_at: string };
type VariantRow = { id: string; experiment_id: string; label: string; content: string; impressions: number; conversions: number };

function Ab() {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ name: "", hypothesis: "", a: "", b: "" });

  const load = useCallback(async () => {
    const sb = supabase();
    const [e, v] = await Promise.all([
      sb.from("experiments").select("id,project_id,name,hypothesis,status,winner_label,created_at").is("deleted_at", null).order("created_at", { ascending: false }).limit(50),
      sb.from("experiment_variants").select("id,experiment_id,label,content,impressions,conversions").limit(500),
    ]);
    const first = e.error ?? v.error;
    if (first) setError(first.message);
    setExperiments((e.data ?? []) as Experiment[]);
    setVariants((v.data ?? []) as VariantRow[]);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function create() {
    if (!draft.name.trim() || !draft.a.trim() || !draft.b.trim()) { setError("محتاج اسم ونسختين."); return; }
    setBusy(true); setError(null); setNote(null);
    try {
      const sb = supabase();
      const { data: session } = await sb.auth.getSession();
      const id = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("id") : null;
      const project = await sb.from("projects").select("id,workspace_id,organization_id").eq("id", id ?? "").maybeSingle();
      if (!project.data) { setError("اللينك ناقص — لازم يكون فيه ?id=<المشروع>."); return; }
      const p = project.data as { id: string; workspace_id: string; organization_id: string };
      const exp = await sb.from("experiments").insert({
        workspace_id: p.workspace_id, organization_id: p.organization_id, project_id: p.id,
        name: draft.name.trim(), hypothesis: draft.hypothesis.trim() || null, status: "running",
        created_by: session.session?.user.id ?? null,
      }).select("id").single();
      if (exp.error) { setError(exp.error.message); return; }
      const rows = [
        { label: "A", content: draft.a.trim() },
        { label: "B", content: draft.b.trim() },
      ].map((r) => ({ ...r, workspace_id: p.workspace_id, organization_id: p.organization_id, experiment_id: exp.data.id as string, created_by: session.session?.user.id ?? null }));
      const ins = await sb.from("experiment_variants").insert(rows);
      if (ins.error) { setError(ins.error.message); return; }
      setDraft({ name: "", hypothesis: "", a: "", b: "" });
      setNote("التجربة اتعملت بنسختين — سجّل المشاهدات والتحويلات عشان يطلع حكم.");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function setNumbers(v: VariantRow, impressions: number, conversions: number) {
    if (conversions > impressions) { setError("التحويلات مش ممكن تزيد عن المشاهدات."); return; }
    setBusy(true); setError(null);
    const sb = supabase();
    const { error: writeError } = await sb.from("experiment_variants").update({ impressions, conversions }).eq("id", v.id);
    if (writeError) setError(writeError.message);
    await load();
    setBusy(false);
  }

  async function decide(experiment: Experiment) {
    const rows = variants.filter((v) => v.experiment_id === experiment.id).map<Variant>((v) => ({ label: v.label, impressions: v.impressions, conversions: v.conversions }));
    const verdict = scoreExperiment(rows);
    if (verdict.status !== "winner") { setNote(verdict.detail); return; }
    setBusy(true);
    const sb = supabase();
    const { error: writeError } = await sb.from("experiments").update({ status: "decided", winner_label: verdict.winner, decided_at: new Date().toISOString(), decision_note: verdict.detail }).eq("id", experiment.id);
    if (writeError) setError(writeError.message); else setNote(verdict.detail);
    await load();
    setBusy(false);
  }

  const summary = useMemo(() => {
    const map: Record<string, ReturnType<typeof scoreExperiment>> = {};
    for (const e of experiments) {
      const rows = variants.filter((v) => v.experiment_id === e.id).map<Variant>((v) => ({ label: v.label, impressions: v.impressions, conversions: v.conversions }));
      map[e.id] = scoreExperiment(rows);
    }
    return map;
  }, [experiments, variants]);

  return (
    <Shell title="اختبارات A/B">
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="mb-4 border border-line px-3 py-2 text-xs">{note}</p>}

      <section className="mb-6 border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">تجربة جديدة</h2>
        <div className="flex flex-wrap gap-2">
          <label className="min-w-[200px] flex-1 text-xs">الاسم
            <input className="mt-1 w-full border border-line px-2 py-1" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="عنوان الإعلان: سعر مقابل فخامة" />
          </label>
          <label className="min-w-[200px] flex-1 text-xs">الفرضية
            <input className="mt-1 w-full border border-line px-2 py-1" value={draft.hypothesis} onChange={(e) => setDraft({ ...draft, hypothesis: e.target.value })} placeholder="السعر في العنوان بيرفع التحويل" />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <label className="min-w-[200px] flex-1 text-xs">النسخة A
            <textarea className="mt-1 h-16 w-full border border-line px-2 py-1" value={draft.a} onChange={(e) => setDraft({ ...draft, a: e.target.value })} />
          </label>
          <label className="min-w-[200px] flex-1 text-xs">النسخة B
            <textarea className="mt-1 h-16 w-full border border-line px-2 py-1" value={draft.b} onChange={(e) => setDraft({ ...draft, b: e.target.value })} />
          </label>
        </div>
        <button onClick={create} disabled={busy} className="btn btn-primary mt-2">ابدأ التجربة</button>
        <p className="mt-2 text-xs text-muted">الحكم بيتحسب من الأرقام: محتاج {MIN_IMPRESSIONS_PER_VARIANT} مشاهدة على الأقل لكل نسخة.</p>
      </section>

      <section className="border border-line p-4">
        <h2 className="mb-2 text-sm font-semibold">التجارب ({experiments.length})</h2>
        {experiments.length === 0 && <p className="text-xs text-muted">مفيش تجارب. ابدأ واحدة فوق.</p>}
        <div className="space-y-3">
          {experiments.map((e) => {
            const rows = variants.filter((v) => v.experiment_id === e.id);
            const verdict = summary[e.id];
            return (
              <article key={e.id} className="border border-line px-3 py-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">{e.name}</h3>
                  <span className="text-xs text-muted">{e.status === "decided" ? `محسوم: ${e.winner_label}` : "شغالة"}</span>
                </div>
                {e.hypothesis && <p className="mt-1 text-xs text-muted">{e.hypothesis}</p>}
                <div className="mt-2 space-y-1">
                  {rows.map((v) => (
                    <div key={v.id} className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="w-4 font-semibold">{v.label}</span>
                      <span className="flex-1 truncate">{v.content}</span>
                      <input
                        type="number" min={0} className="w-20 border border-line px-1" defaultValue={v.impressions}
                        onBlur={(ev) => setNumbers(v, Number(ev.target.value), v.conversions)} disabled={busy}
                      />
                      <input
                        type="number" min={0} className="w-20 border border-line px-1" defaultValue={v.conversions}
                        onBlur={(ev) => setNumbers(v, v.impressions, Number(ev.target.value))} disabled={busy}
                      />
                      <span className="tabular-nums text-muted">{v.impressions > 0 ? `${Math.round((v.conversions / v.impressions) * 1000) / 10}%` : "—"}</span>
                    </div>
                  ))}
                </div>
                {verdict && <p className="mt-2 text-xs">{verdict.detail}</p>}
                {e.status !== "decided" && <button onClick={() => decide(e)} disabled={busy} className="btn mt-2">احسم بالحكم</button>}
              </article>
            );
          })}
        </div>
      </section>
    </Shell>
  );
}

export default function Page() {
  return <AuthGuard><Ab /></AuthGuard>;
}
