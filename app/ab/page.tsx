"use client";
// A/B: an experiment, its variants, and a verdict only when the numbers carry it.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton, Textarea } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { MIN_IMPRESSIONS_PER_VARIANT, scoreExperiment, type Variant } from "@/lib/ab/score";
import { toArabicDigits } from "@/lib/text/digits";

type Experiment = { id: string; project_id: string; name: string; hypothesis: string | null; status: string; winner_label: string | null; created_at: string };
type VariantRow = { id: string; experiment_id: string; label: string; content: string; impressions: number; conversions: number };

const numberInput = {
  width: 76,
  padding: "4px 6px",
  borderRadius: "var(--radius-field)",
  border: "1px solid var(--border-hair)",
  background: "var(--surface-sunken)",
  color: "var(--text-primary)",
  fontVariantNumeric: "tabular-nums",
} as const;

function Ab() {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState({ name: "", hypothesis: "", a: "", b: "" });

  const load = useCallback(async () => {
    setLoading(true);
    const sb = supabase();
    const [e, v] = await Promise.all([
      sb.from("experiments").select("id,project_id,name,hypothesis,status,winner_label,created_at").is("deleted_at", null).order("created_at", { ascending: false }).limit(50),
      sb.from("experiment_variants").select("id,experiment_id,label,content,impressions,conversions").limit(500),
    ]);
    const first = e.error ?? v.error;
    if (first) setError(first.message);
    setExperiments((e.data ?? []) as Experiment[]);
    setVariants((v.data ?? []) as VariantRow[]);
    setLoading(false);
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
      if (!project.data) { setError("الصفحة محتاجة مشروع — افتحها من شاشة المشاريع."); return; }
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

  const decided = experiments.filter((e) => e.status === "decided").length;

  return (
    <AuthGuard>
      <Shell title="اختبارات A/B">
        <PageHeader
          eyebrow="الذكاء"
          title="اختبارات A/B"
          description={`تجربة بنسختين، والرقم اللي بيحسمها. الحكم محتاج ${toArabicDigits(String(MIN_IMPRESSIONS_PER_VARIANT))} مشاهدة على الأقل لكل نسخة — أقل من كده الشاشة بتقول «مش كفاية داتا» ومبتختارش.`}
          actions={
            <>
              <Badge tone="neutral">{`${toArabicDigits(String(experiments.length))} تجربة`}</Badge>
              <Badge tone="success">{`${toArabicDigits(String(decided))} محسومة`}</Badge>
              <Badge tone="info">{`${toArabicDigits(String(experiments.length - decided))} شغّالة`}</Badge>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلتش">{error}</Banner> : null}
          {note ? <Banner tone="info">{note}</Banner> : null}

          <Card title="تجربة جديدة" description="بتتسجل بنسختين شغّالتين على طول. الحكم بعد كده بييجي من الأرقام.">
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end", minWidth: 0 }}>
              <Input label="الاسم" value={draft.name} onChange={(next) => setDraft({ ...draft, name: next })} placeholder="عنوان الإعلان: سعر مقابل فخامة" />
              <Input label="الفرضية" value={draft.hypothesis} onChange={(next) => setDraft({ ...draft, hypothesis: next })} placeholder="السعر في العنوان بيرفع التحويل" />
            </div>
            <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", marginTop: "var(--space-3)", minWidth: 0 }}>
              <Textarea label="النسخة A" rows={4} value={draft.a} onChange={(next) => setDraft({ ...draft, a: next })} placeholder="نص النسخة الأولى" />
              <Textarea label="النسخة B" rows={4} value={draft.b} onChange={(next) => setDraft({ ...draft, b: next })} placeholder="نص النسخة التانية" />
            </div>
            <div style={{ marginTop: "var(--space-3)" }}>
              <Button onClick={() => void create()} loading={busy}>ابدأ التجربة</Button>
            </div>
          </Card>

          <Card title="التجارب" description={`${toArabicDigits(String(experiments.length))} تجربة، الأحدث فوق.`}>
            {loading ? (
              <div style={{ display: "grid", gap: 10 }}>
                <Skeleton height={80} />
                <Skeleton height={80} />
              </div>
            ) : experiments.length === 0 ? (
              <EmptyState art="generic" title="مفيش تجارب لسه" description="ابدأ واحدة من الكارت اللي فوق — نسختين ونفس المنتج، وبعدها سجّل الأرقام هنا." />
            ) : (
              <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
                {experiments.map((e) => {
                  const rows = variants.filter((v) => v.experiment_id === e.id);
                  const verdict = summary[e.id];
                  return (
                    <div key={e.id} style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                        <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{e.name}</strong>
                        <Badge tone={e.status === "decided" ? "success" : "info"}>
                          {e.status === "decided" ? `محسوم: ${e.winner_label ?? "—"}` : "شغالة"}
                        </Badge>
                      </div>
                      {e.hypothesis ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{e.hypothesis}</span> : null}
                      <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                        {rows.map((v) => (
                          <div key={v.id} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", minWidth: 0 }}>
                            <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{v.label}</strong>
                            <span style={{ flex: "1 1 140px", minWidth: 0, fontSize: "var(--text-13)", color: "var(--text-secondary)", overflowWrap: "anywhere" }}>{v.content}</span>
                            <input
                              type="number" min={0} style={numberInput} defaultValue={v.impressions} aria-label="مشاهدات"
                              onBlur={(ev) => void setNumbers(v, Number(ev.target.value), v.conversions)} disabled={busy}
                            />
                            <input
                              type="number" min={0} style={numberInput} defaultValue={v.conversions} aria-label="تحويلات"
                              onBlur={(ev) => void setNumbers(v, v.impressions, Number(ev.target.value))} disabled={busy}
                            />
                            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
                              {v.impressions > 0 ? `${toArabicDigits(String(Math.round((v.conversions / v.impressions) * 1000) / 10))}%` : "—"}
                            </span>
                          </div>
                        ))}
                      </div>
                      {verdict ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>{verdict.detail}</span> : null}
                      {e.status !== "decided" ? (
                        <div><Button kind="secondary" onClick={() => void decide(e)} disabled={busy}>احسم بالحكم</Button></div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <AuthGuard><Ab /></AuthGuard>;
}
