"use client";
// A/B testing: the experiment, its variants, and the number that decides it.
//
// A winner is only named when both variants have enough impressions to say anything, so the screen
// shows "مش كفاية داتا" instead of picking whichever rate happens to be higher. The decision is
// recorded with the reason the scorer gave, so a later reader can see why the winner won.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { MIN_IMPRESSIONS_PER_VARIANT, scoreExperiment, type Variant } from "@/lib/ab/score";
import { Card, DataTable, Stat } from "@/components/ui";

type Experiment = {
  id: string;
  project_id: string;
  name: string;
  hypothesis: string | null;
  metric: string;
  status: "draft" | "running" | "decided" | "abandoned";
  winner_label: string | null;
  decision_note: string | null;
  decided_at: string | null;
  created_at: string;
};

type VariantRow = { id: string; experiment_id: string; label: string; content: string; impressions: number; conversions: number };

const STATUS_TITLES: Record<Experiment["status"], string> = {
  draft: "مسودة",
  running: "شغّالة",
  decided: "اتحسمت",
  abandoned: "اتسابت",
};

function ExperimentsPage() {
  const [projectId, setProjectId] = useState("");
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [draft, setDraft] = useState({ name: "", hypothesis: "" });
  const [variantDraft, setVariantDraft] = useState<Record<string, { label: string; content: string }>>({});
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    const sb = supabase();
    const base = sb.from("experiments").select("id,project_id,name,hypothesis,metric,status,winner_label,decision_note,decided_at,created_at").is("deleted_at", null).order("created_at", { ascending: false }).limit(100);
    const rows = id ? await base.eq("project_id", id) : await base;
    if (rows.error) setError(rows.error.message);
    const list = (rows.data ?? []) as Experiment[];
    setExperiments(list);
    if (list.length) {
      const vs = await sb.from("experiment_variants").select("id,experiment_id,label,content,impressions,conversions").in("experiment_id", list.map((row) => row.id)).limit(500);
      if (vs.error) setError(vs.error.message);
      setVariants((vs.data ?? []) as VariantRow[]);
    } else {
      setVariants([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const scored = useMemo(() => {
    const map: Record<string, ReturnType<typeof scoreExperiment>> = {};
    for (const experiment of experiments) {
      const own = variants.filter((variant) => variant.experiment_id === experiment.id);
      map[experiment.id] = scoreExperiment(own.map((variant): Variant => ({ label: variant.label, impressions: variant.impressions, conversions: variant.conversions })));
    }
    return map;
  }, [experiments, variants]);

  const totals = useMemo(() => {
    const decided = experiments.filter((experiment) => experiment.status === "decided").length;
    const running = experiments.filter((experiment) => experiment.status === "running").length;
    const ready = experiments.filter((experiment) => scored[experiment.id]?.status === "winner").length;
    return { decided, running, ready };
  }, [experiments, scored]);

  async function create() {
    if (!projectId) {
      setError("افتح الشاشة بمعرّف المشروع: /experiments?id=<project>");
      return;
    }
    if (draft.name.trim().length < 3) {
      setError("اسم التجربة قصير.");
      return;
    }
    setBusy(true);
    setError(null);
    const { error: writeError } = await supabase().from("experiments").insert({ project_id: projectId, name: draft.name.trim(), hypothesis: draft.hypothesis.trim() || null });
    setBusy(false);
    if (writeError) setError(writeError.message);
    else {
      setNote("التجربة اتسجلت كمسودة.");
      setDraft({ name: "", hypothesis: "" });
      void load();
    }
  }

  async function addVariant(experimentId: string) {
    const entry = variantDraft[experimentId];
    if (!entry || entry.label.trim().length === 0 || entry.content.trim().length === 0) {
      setError("النسخة محتاجة اسم ونص.");
      return;
    }
    const { error: writeError } = await supabase().from("experiment_variants").insert({ experiment_id: experimentId, label: entry.label.trim(), content: entry.content.trim() });
    if (writeError) setError(writeError.message);
    else {
      setVariantDraft((current) => ({ ...current, [experimentId]: { label: "", content: "" } }));
      void load();
    }
  }

  async function setNumbers(variant: VariantRow, impressions: number, conversions: number) {
    if (!Number.isFinite(impressions) || !Number.isFinite(conversions) || impressions < 0 || conversions < 0) {
      setError("الأرقام لازم تكون موجبة.");
      return;
    }
    if (conversions > impressions) {
      setError("التحويلات أكبر من الظهور — الرقم غلط.");
      return;
    }
    const { error: writeError } = await supabase().from("experiment_variants").update({ impressions, conversions }).eq("id", variant.id);
    if (writeError) setError(writeError.message);
    else void load();
  }

  async function decide(experiment: Experiment) {
    const verdict = scored[experiment.id];
    if (!verdict || verdict.status !== "winner" || !verdict.winner) {
      setError("مش هينفع نحسم: مفيش فايز واضح بالأرقام الحالية.");
      return;
    }
    const { error: writeError } = await supabase()
      .from("experiments")
      .update({ status: "decided", winner_label: verdict.winner, decision_note: verdict.detail, decided_at: new Date().toISOString() })
      .eq("id", experiment.id);
    if (writeError) setError(writeError.message);
    else {
      setNote(`اتحسمت: ${verdict.winner}`);
      void load();
    }
  }

  return (
    <AuthGuard>
      <Shell title="اختبار A/B">
        {error && <p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p>}
        {note && <p className="text-sm" style={{ color: "var(--ok, #0a7)" }}>{note}</p>}

        <div style={{ display: "grid", gap: 12 }}>
          <Card title="الحالة" note={`الحكم بيتاخد عند ${MIN_IMPRESSIONS_PER_VARIANT} ظهور على الأقل لكل نسخة. أقل من كده الشاشة بتقول «مش كفاية داتا» ومبتختارش.`}>
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <Stat label="تجارب" value={String(experiments.length)} />
              <Stat label="شغّالة" value={String(totals.running)} />
              <Stat label="جاهزة للحسم" value={String(totals.ready)} tone={totals.ready > 0 ? "ok" : "muted"} />
              <Stat label="اتحسمت" value={String(totals.decided)} />
            </div>
          </Card>

          {experiments.length === 0 && <p className="text-sm text-muted">مفيش تجارب على المشروع ده لسه.</p>}

          {experiments.map((experiment) => {
            const verdict = scored[experiment.id];
            const own = variants.filter((variant) => variant.experiment_id === experiment.id);
            return (
              <Card
                key={experiment.id}
                title={`${experiment.name} · ${STATUS_TITLES[experiment.status]}`}
                note={experiment.hypothesis ?? "مفيش فرضية مسجّلة"}
              >
                <DataTable
                  rows={own as unknown as Record<string, unknown>[]}
                  rowKey={(row) => String(row.id)}
                  empty="مفيش نسخ — ضيف نسختين على الأقل."
                  columns={[
                    { key: "label", title: "النسخة" },
                    { key: "impressions", title: "ظهور" },
                    { key: "conversions", title: "تحويلات" },
                    { key: "rate", title: "المعدل", render: (row) => {
                      const found = verdict?.variants.find((variant) => variant.label === row.label);
                      return found?.rate === null || found?.rate === undefined ? "مفيش داتا" : `${found.rate}%`;
                    } },
                    { key: "winner", title: "", render: (row) => (verdict?.winner === row.label ? "الفايز" : "") },
                    { key: "numbers", title: "تسجيل الأرقام", render: (row) => {
                      const variant = row as unknown as VariantRow;
                      return (
                        <span style={{ display: "inline-flex", gap: 4 }}>
                          <input className="field-input" style={{ width: 70 }} type="number" min={0} defaultValue={variant.impressions}
                            onBlur={(event) => void setNumbers(variant, Number(event.target.value), variant.conversions)} />
                          <input className="field-input" style={{ width: 70 }} type="number" min={0} defaultValue={variant.conversions}
                            onBlur={(event) => void setNumbers(variant, variant.impressions, Number(event.target.value))} />
                        </span>
                      );
                    } },
                  ]}
                />

                <p className="text-xs text-muted" style={{ marginTop: 8 }}>
                  {verdict?.detail ?? "مفيش حكم لسه."}
                </p>

                {experiment.status !== "decided" && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                    <input className="field-input" placeholder="اسم النسخة" value={variantDraft[experiment.id]?.label ?? ""}
                      onChange={(event) => setVariantDraft((current) => ({ ...current, [experiment.id]: { label: event.target.value, content: current[experiment.id]?.content ?? "" } }))} />
                    <input className="field-input" placeholder="نص النسخة" value={variantDraft[experiment.id]?.content ?? ""}
                      onChange={(event) => setVariantDraft((current) => ({ ...current, [experiment.id]: { label: current[experiment.id]?.label ?? "", content: event.target.value } }))} />
                    <button className="btn btn-quiet" onClick={() => void addVariant(experiment.id)}>ضيف نسخة</button>
                    <button className="btn" disabled={verdict?.status !== "winner"} onClick={() => void decide(experiment)}>اعتمد الفايز</button>
                  </div>
                )}
                {experiment.status === "decided" && (
                  <p className="text-xs" style={{ marginTop: 8 }}>
                    اتحسمت على «{experiment.winner_label}» — {experiment.decision_note}
                  </p>
                )}
              </Card>
            );
          })}

          <Card title="تجربة جديدة" note="بتتسجل مسودة. الحسم محتاج أرقام حقيقية — مفيش فايز من غير ظهور وتحويلات.">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input className="field-input" placeholder="اسم التجربة" value={draft.name} onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))} />
              <input className="field-input" placeholder="الفرضية" value={draft.hypothesis} onChange={(event) => setDraft((current) => ({ ...current, hypothesis: event.target.value }))} />
              <button className="btn" disabled={busy} onClick={() => void create()}>سجّل</button>
            </div>
          </Card>
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <ExperimentsPage />;
}
