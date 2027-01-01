"use client";
// A/B testing: the experiment, its variants, and the number that decides it.
//
// A winner is only named when both variants have enough impressions to say anything, so the screen
// shows "مش كفاية داتا" instead of picking whichever rate happens to be higher. The decision is
// recorded with the reason the scorer gave, so a later reader can see why the winner won.
import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Skeleton, Table } from "@/components/ui/kit";
import { supabase } from "@/lib/supabase";
import { MIN_IMPRESSIONS_PER_VARIANT, scoreExperiment, type Variant } from "@/lib/ab/score";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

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

const STATUS_TONE: Record<Experiment["status"], "neutral" | "info" | "success" | "warning"> = {
  draft: "neutral",
  running: "info",
  decided: "success",
  abandoned: "warning",
};

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div style={{ display: "grid", gap: 4, minWidth: 0, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)" }}>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</span>
      <span style={{ fontSize: "var(--text-xl)", fontWeight: "var(--weight-title)" as unknown as number, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{value}</span>
      {hint ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{hint}</span> : null}
    </div>
  );
}

function ExperimentsPage() {
  const [projectId, setProjectId] = useState("");
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [draft, setDraft] = useState({ name: "", hypothesis: "" });
  const [variantDraft, setVariantDraft] = useState<Record<string, { label: string; content: string }>>({});
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    setProjectId(id);
    setLoading(true);
    const sb = supabase();
    const base = sb.from("experiments").select("id,project_id,name,hypothesis,metric,status,winner_label,decision_note,decided_at,created_at").is("deleted_at", null).order("created_at", { ascending: false }).limit(100);
    const rows = id ? await base.eq("project_id", id) : await base;
    if (rows.error) setError(humanError(rows.error));
    const list = (rows.data ?? []) as Experiment[];
    setExperiments(list);
    if (list.length) {
      const vs = await sb.from("experiment_variants").select("id,experiment_id,label,content,impressions,conversions").in("experiment_id", list.map((row) => row.id)).limit(500);
      if (vs.error) setError(humanError(vs.error));
      setVariants((vs.data ?? []) as VariantRow[]);
    } else {
      setVariants([]);
    }
    setLoading(false);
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
      setError("الصفحة محتاجة مشروع — افتحها من شاشة المشاريع.");
      return;
    }
    if (draft.name.trim().length < 3) {
      setError("اسم التجربة قصير.");
      return;
    }
    setBusy(true);
    setError(null);
    const { data: written, error: writeError } = await supabase()
      .from("experiments")
      .insert({ project_id: projectId, name: draft.name.trim(), hypothesis: draft.hypothesis.trim() || null })
      .select("id");
    setBusy(false);
    if (writeError) setError(humanWriteError(writeError));
    else if (!(written ?? []).length) setError("التجربة ماتسجلتش — الصلاحية منعت الكتابة. جرّب تاني.");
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
    const { data: written, error: writeError } = await supabase()
      .from("experiment_variants")
      .insert({ experiment_id: experimentId, label: entry.label.trim(), content: entry.content.trim() })
      .select("id");
    if (writeError) setError(humanWriteError(writeError));
    else if (!(written ?? []).length) setError("النسخة ماتسجلتش — الصلاحية منعت الكتابة. جرّب تاني.");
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
    const { data: written, error: writeError } = await supabase()
      .from("experiment_variants")
      .update({ impressions, conversions })
      .eq("id", variant.id)
      .select("id");
    if (writeError) setError(humanWriteError(writeError));
    else if (!(written ?? []).length) setError("الأرقام ماتسجلتش — الصلاحية منعت الكتابة. جرّب تاني.");
    else void load();
  }

  async function decide(experiment: Experiment) {
    const verdict = scored[experiment.id];
    if (!verdict || verdict.status !== "winner" || !verdict.winner) {
      setError("مش هينفع نحسم: مفيش فايز واضح بالأرقام الحالية.");
      return;
    }
    const { data: written, error: writeError } = await supabase()
      .from("experiments")
      .update({ status: "decided", winner_label: verdict.winner, decision_note: verdict.detail, decided_at: new Date().toISOString() })
      .eq("id", experiment.id)
      .select("id");
    if (writeError) setError(humanWriteError(writeError));
    else if (!(written ?? []).length) setError("الحكم ماتسجلش — الصلاحية منعت الكتابة. جرّب تاني.");
    else {
      setNote(`اتحسمت: ${verdict.winner}`);
      void load();
    }
  }

  return (
    <AuthGuard>
      <Shell title="اختبار A/B">
        <PageHeader
          eyebrow="الذكاء"
          title="اختبار A/B"
          description={`التجربة ونسخها والرقم اللي بيحسمها. الحكم بيتاخد عند ${toArabicDigits(String(MIN_IMPRESSIONS_PER_VARIANT))} ظهور على الأقل لكل نسخة — وأقل من كده الشاشة بتقول «مش كفاية داتا» ومبتختارش.`}
          actions={
            <>
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(experiments.length))} تجربة`}</Badge>}
              {loading ? null : <Badge tone="info">{`${toArabicDigits(String(totals.running))} شغّالة`}</Badge>}
              {loading ? null : <Badge tone={totals.ready > 0 ? "success" : "neutral"}>{`${toArabicDigits(String(totals.ready))} جاهزة للحسم`}</Badge>}
              {loading ? null : <Badge tone="neutral">{`${toArabicDigits(String(totals.decided))} اتحسمت`}</Badge>}
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}
          {/* مصدر الأرقام: الشاشة دي مابتوزّعش زوار. الأرقام اللي بتدخلها بنفسك من المنصة اللي بتشغّل
              عليها (إعلان/بريد/واتساب). من غير السطر ده الشاشة بتقرا كأنها بتقيس توزيع أوتوماتيك. */}
          <Banner tone="info" title="الأرقام دي من عندك، مش من توزيع أوتوماتيك">
            الشاشة مابتوزّعش زوار على النسخ. بتكتب عدد المشاهدات والتحويلات لكل نسخة من الأداة اللي بتشغّل
            عليها الإعلان، والحكم بيتحسب من الأرقام دي.
          </Banner>
          {note ? <Banner tone="success">{note}</Banner> : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="30%" height={14} />
              <Skeleton height={120} />
              <Skeleton height={120} />
            </div>
          ) : (
            <>
              {experiments.length === 0 ? (
                <Card>
                  <EmptyState
                    art="generic"
                    title="مفيش تجارب على المشروع ده لسه"
                    description="سجّل تجربة تحت كمسودة، وضيف نسختين على الأقل، وبعدها سجّل الظهور والتحويلات لحد ما الحكم يبقى ممكن."
                  />
                </Card>
              ) : (
                experiments.map((experiment) => {
                  const verdict = scored[experiment.id];
                  const own = variants.filter((variant) => variant.experiment_id === experiment.id);
                  return (
                    <Card
                      key={experiment.id}
                      title={experiment.name}
                      description={experiment.hypothesis ?? "مفيش فرضية مسجّلة"}
                      actions={<Badge tone={STATUS_TONE[experiment.status]}>{STATUS_TITLES[experiment.status]}</Badge>}
                    >
                      <Table<VariantRow>
                        rows={own}
                        empty={<div style={{ padding: "var(--space-4)", fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش نسخ — ضيف نسختين على الأقل.</div>}
                        columns={[
                          { key: "label", label: "النسخة" },
                          { key: "impressions", label: "ظهور", render: (row) => toArabicDigits(String(row.impressions)) },
                          { key: "conversions", label: "تحويلات", render: (row) => toArabicDigits(String(row.conversions)) },
                          {
                            key: "rate",
                            label: "المعدل",
                            render: (row) => {
                              const found = verdict?.variants.find((variant) => variant.label === row.label);
                              return found?.rate === null || found?.rate === undefined ? "مفيش داتا" : `${toArabicDigits(String(found.rate))}%`;
                            },
                          },
                          { key: "winner", label: "الفايز", render: (row) => (verdict?.winner === row.label ? <Badge tone="success">الفايز</Badge> : "—") },
                          {
                            key: "numbers",
                            label: "تسجيل الأرقام",
                            render: (row) => (
                              <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
                                <input
                                  style={{ width: 68, padding: "4px 6px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-hair)", background: "var(--surface-sunken)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}
                                  type="number"
                                  min={0}
                                  max={100000000}
                                  aria-label="ظهور"
                                  defaultValue={row.impressions}
                                  onBlur={(event) => void setNumbers(row, Number(event.target.value), row.conversions)}
                                />
                                <input
                                  style={{ width: 68, padding: "4px 6px", borderRadius: "var(--radius-field)", border: "1px solid var(--border-hair)", background: "var(--surface-sunken)", color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}
                                  type="number"
                                  min={0}
                                  max={100000000}
                                  aria-label="تحويلات"
                                  defaultValue={row.conversions}
                                  onBlur={(event) => void setNumbers(row, row.impressions, Number(event.target.value))}
                                />
                              </span>
                            ),
                          },
                        ]}
                      />

                      <p style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", marginTop: "var(--space-3)", lineHeight: 1.8 }}>{verdict?.detail ?? "مفيش حكم لسه."}</p>

                      {experiment.status !== "decided" ? (
                        <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", alignItems: "end", marginTop: "var(--space-3)", minWidth: 0 }}>
                          <Input
                            label="اسم النسخة"
                            value={variantDraft[experiment.id]?.label ?? ""}
                            onChange={(next) => setVariantDraft((current) => ({ ...current, [experiment.id]: { label: next, content: current[experiment.id]?.content ?? "" } }))}
                            placeholder="نسخة ب"
                          />
                          <Input
                            label="نص النسخة"
                            value={variantDraft[experiment.id]?.content ?? ""}
                            onChange={(next) => setVariantDraft((current) => ({ ...current, [experiment.id]: { label: current[experiment.id]?.label ?? "", content: next } }))}
                            placeholder="العنوان أو الصورة اللي بتتغير"
                          />
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <Button kind="secondary" onClick={() => void addVariant(experiment.id)}>ضيف نسخة</Button>
                            <Button disabled={verdict?.status !== "winner"} onClick={() => void decide(experiment)}>اعتمد الفايز</Button>
                          </div>
                        </div>
                      ) : (
                        <Banner tone="success" title="اتحسمت">{`على «${experiment.winner_label ?? "—"}» — ${experiment.decision_note ?? ""}`}</Banner>
                      )}
                    </Card>
                  );
                })
              )}

              <Card title="تجربة جديدة" description="بتتسجل مسودة. الحسم محتاج أرقام حقيقية — مفيش فايز من غير ظهور وتحويلات.">
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", alignItems: "end", minWidth: 0 }}>
                  <Input
                    label="اسم التجربة"
                    value={draft.name}
                    onChange={(next) => setDraft((current) => ({ ...current, name: next }))}
                    placeholder="عنوان مختلف على صفحة المنتج"
                    error={error === "اسم التجربة قصير." ? "الاسم لازم 3 حروف على الأقل" : undefined}
                  />
                  <Input label="الفرضية" value={draft.hypothesis} onChange={(next) => setDraft((current) => ({ ...current, hypothesis: next }))} placeholder="العنوان اللي بيوعد بالسعر بيكسب" />
                  {/* type="button": a press must run `create` and stay on the form with the answer, not
                      submit whatever form it happens to sit in. */}
                  <Button type="button" onClick={() => void create()} loading={busy}>سجّل</Button>
                </div>
              </Card>
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

export default function Page() {
  return <ExperimentsPage />;
}
