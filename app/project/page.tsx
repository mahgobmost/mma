"use client";
// The brand brain, field by field: what is known, what it stands on, and what is still missing.
//
// The catalogue of fields is the screen. A person reads a section, opens the one field they can
// answer, and writes it with its tag and its source; every write is a new version, never an overwrite.
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { ProjectPicker } from "@/components/project-picker";
import { ratioText, ratioWithLabel } from "@/lib/ui/ratio";
import { Shell } from "@/components/shell";
import { Badge, Banner, Button, Card, EmptyState, Input, PageHeader, Select, Skeleton, Textarea, ErrorLine } from "@/components/ui/kit";
import { BrainSuggestions } from "@/components/brand-brain/suggestions";
import { supabase } from "@/lib/supabase";
import {
  completeness,
  isComplete,
  validateWrite,
  TAG_LABELS,
  CONFIDENCE_LABELS,
  type Confidence,
  type FieldRow,
  type SectionLike,
  type Tag,
} from "@/lib/brand-brain/rules";
import { toArabicDigits } from "@/lib/text/digits";
import { humanError, humanWriteError } from "@/lib/ui/error-text";

type FieldDef = { key: string; label: string; type: string; question: string; columns: { key: string; label: string }[] | null };
type Section = { key: string; label: string; fields: FieldDef[] };
type Project = { id: string; product_name: string; country: string; status: string };

const TAG_TONE: Record<Tag, "success" | "info" | "warning" | "neutral"> = { FACT: "success", INFERENCE: "info", ASSUMPTION: "warning", MISSING: "neutral" };

function valuePreview(v: unknown, type: string): string {
  if (v === null || v === undefined) return "لسه فاضي";
  if (type === "list" && Array.isArray(v)) return `${toArabicDigits(String(v.length))} صف`;
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 120 ? `${s.slice(0, 120)}…` : s;
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div style={{ display: "grid", gap: 4, minWidth: 0, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)" }}>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{label}</span>
      <span style={{ fontSize: "var(--text-xl)", fontWeight: "var(--weight-title)" as unknown as number, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>{value}</span>
      {hint ? <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.7 }}>{hint}</span> : null}
    </div>
  );
}

function BrandBrain() {
  const params = useSearchParams();
  const projectId = params.get("id") ?? "";
  const [project, setProject] = useState<Project | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [rows, setRows] = useState<FieldRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [promotion, setPromotion] = useState<{ section: string; field: string; label: string } | null>(null);

  const load = useCallback(async () => {
    if (!projectId) { setLoading(false); return; }
    const sb = supabase();
    setLoading(true);
    const [pRes, secRes, defRes, rowRes] = await Promise.all([
      sb.from("projects").select("id,product_name,country,status").eq("id", projectId).maybeSingle(),
      sb.from("brand_brain_sections").select("key,label,order_no").order("order_no"),
      sb.from("brand_brain_field_defs").select("section_key,field_key,label,field_type,missing_question,columns,order_no").order("order_no"),
      sb.from("brand_brain_fields").select("section_key,field_key,item_key,value,tag,source,confidence,version").eq("project_id", projectId),
    ]);
    if (pRes.error) setError(humanError(pRes.error));
    else if (!pRes.data) setError("المشروع مش موجود أو مش من حقك تشوفه.");
    // The catalogue of fields is the screen. A failed read used to leave `defs` empty, so every
    // section rendered with no fields and the completeness read 0% — "the brain is empty" printed
    // for a database that was simply not read.
    if (defRes.error) setError(humanError(defRes.error));
    if (secRes.error) setError(humanError(secRes.error));
    if (rowRes.error) setError(humanError(rowRes.error));
    const defs = (defRes.data ?? []) as Array<{ section_key: string; field_key: string; label: string; field_type: string; missing_question: string; columns: { key: string; label: string }[] | null }>;
    const built: Section[] = ((secRes.data ?? []) as Array<{ key: string; label: string }>).map((s) => ({
      key: s.key,
      label: s.label,
      fields: defs.filter((d) => d.section_key === s.key).map((d) => ({
        key: d.field_key, label: d.label, type: d.field_type, question: d.missing_question, columns: d.columns,
      })),
    }));
    setProject((pRes.data as Project) ?? null);
    setSections(built);
    setRows((rowRes.data ?? []) as FieldRow[]);
    setLoading(false);
  }, [projectId]);

  useEffect(() => { void load(); }, [load]);

  const sectionLikes: SectionLike[] = useMemo(
    () => sections.map((s) => ({ key: s.key, label: s.label, fields: s.fields.map((f) => ({ key: f.key, label: f.label, question: f.question })) })),
    [sections],
  );
  const stats = useMemo(() => completeness(rows, sectionLikes), [rows, sectionLikes]);
  const rowMap = useMemo(
    () => new Map(rows.filter((r) => r.item_key === "default").map((r) => [`${r.section_key}.${r.field_key}`, r])),
    [rows],
  );
  const missingCount = stats.total - stats.done;

  async function save(section: Section, field: FieldDef, payload: { value: unknown; tag: Tag; source: string; confidence: Confidence | null }) {
    const errors = validateWrite({ tag: payload.tag, source: payload.source || null, value: payload.value });
    if (errors.length) { setError(errors.join(" · ")); setNotice(null); return; }
    setError(null); setNotice(null); setSaving(field.key);
    const { error: writeError } = await supabase().rpc("bb_write", {
      p_project: projectId,
      p_section: section.key,
      p_field: field.key,
      p_item: "default",
      p_value: payload.value,
      p_tag: payload.tag,
      p_source: payload.source || null,
      p_confidence: payload.confidence,
      p_reason: "تعديل يدوي من شاشة البراند برين",
      p_author: "user",
    });
    setSaving(null);
    if (writeError) {
      setError(humanError(writeError));
      if (writeError.message.includes("tag_promotion_requires_approval")) {
        setPromotion({ section: section.key, field: field.key, label: field.label });
      }
      return;
    }
    setPromotion(null);
    setNotice(`اتحفظ «${field.label}» كإصدار جديد.`);
    await load();
  }

  async function requestPromotion() {
    if (!promotion) return;
    setError(null); setNotice(null);
    // Read back: a refused insert answers with no rows and no error, and «اتسجل طلب الموافقة» over a request
    // that is not in the approvals screen sends the person to a queue with nothing in it.
    const { data: written, error: writeError } = await supabase().from("approvals").insert({
      project_id: projectId,
      type: "tag_promotion",
      status: "pending",
      payload: { field: `${promotion.section}.${promotion.field}.default`, note: `ترقية وسم «${promotion.label}» لحقيقة` },
    }).select("id");
    if (writeError) { setError(humanWriteError(writeError)); return; }
    if (!((written ?? []) as unknown[]).length) {
      setError("طلب الموافقة ماتسجلش — مفيش صف رجع من القاعدة، فمش هتلاقيه في شاشة الموافقات. يا إما مش من حقك تطلب ترقية.");
      return;
    }
    setNotice("اتسجل طلب الموافقة. افتح شاشة الموافقات واعتمده، وبعدها تقدر ترقّي الوسم.");
    setPromotion(null);
  }

  if (!projectId) {
    return (
      <AuthGuard>
        <Shell title="البراند برين">
          <PageHeader eyebrow="البراند" title="البراند برين" description="ذاكرة البراند: كل حقل وقيمته ومصدره." />
          <Card>
            <ProjectPicker basePath="/project" title="البراند برين" description="البرين بيتقرا ويكتب لمشروع واحد. اختار المشروع وهتفتح حقوله وأقسامه هنا." />
          </Card>
        </Shell>
      </AuthGuard>
    );
  }

  const visibleSections = onlyMissing
    ? sections
        .map((s) => ({ ...s, fields: s.fields.filter((f) => !isComplete(rowMap.get(`${s.key}.${f.key}`))) }))
        .filter((s) => s.fields.length > 0)
    : sections;

  return (
    <AuthGuard>
      <Shell title="البراند برين">
        <PageHeader
          eyebrow="البراند"
          title={project ? project.product_name : "البراند برين"}
          description={`${toArabicDigits(String(stats.total))} حقل في ${toArabicDigits(String(sections.length))} أقسام. كل تعديل بيتسجل كإصدار جديد ومش بيتكتب فوق القديم.`}
          actions={
            <>
              <Badge tone="success">{`${toArabicDigits(String(stats.fillablePct))}% قابل للتعبئة`}</Badge>
              <Badge tone="neutral">{ratioWithLabel(stats.done, stats.total, "مكتمل")}</Badge>
              {project ? <Badge tone="info">{project.status === "active" ? "شغّال" : "مسودة"}</Badge> : null}
              {/* لينك بشكل زرار، مش زرار جوه لينك: `<a>` حوالين `<button>` HTML غير صالح، وبيكسر
                  الـfocus — الكيبورد وقارئ الشاشة مايوصلوش للزرار. الوجهة هي المخرجات، ومفيش راوت
                  بيشغّل المشروع عند الطلب، فالاسم بيقول اللي بيحصل. */}
              <Link
                href={`/outputs/?id=${projectId}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: 40,
                  padding: "10px 18px",
                  borderRadius: "var(--radius-field)",
                  border: "1px solid var(--border-default)",
                  background: "var(--surface-card)",
                  color: "var(--text-primary)",
                  fontSize: "var(--text-sm)",
                  fontWeight: "var(--weight-strong)",
                  textDecoration: "none",
                }}
              >
                المخرجات
              </Link>
            </>
          }
        />

        <div style={{ display: "grid", gap: "var(--space-4)", gridTemplateColumns: "minmax(0, 1fr)", minWidth: 0 }}>
          {error ? <Banner tone="error" title="ماحصلش">{error}</Banner> : null}
          {/* الاقتراحات فوق الحقول: مجموعة واحدة بعددها، والقايمة بتتفتح لما المستخدم يطلبها. */}
          <BrainSuggestions projectId={projectId} onApplied={() => void load()} />
          {notice ? <Banner tone="success">{notice}</Banner> : null}
          {promotion ? (
            <Banner tone="warning" title="ترقية الوسم محتاجة موافقة">
              <div style={{ display: "grid", gap: "var(--space-2)" }}>
                <span>{`«${promotion.label}» وسمه استنتاج أو افتراض، وترقيته لحقيقة محتاجة موافقة معتمدة.`}</span>
                <span><Button kind="secondary" onClick={() => void requestPromotion()}>اطلب موافقة على الترقية</Button></span>
              </div>
            </Banner>
          ) : null}

          {loading ? (
            <div style={{ display: "grid", gap: 10 }}>
              <Skeleton width="32%" height={14} />
              <Skeleton height={110} />
              <Skeleton height={110} />
            </div>
          ) : sections.length === 0 ? (
            <Card>
              <EmptyState art="generic" title="كتالوج البراند برين مش متسجل" description="الأقسام والحقول مش موجودة في القاعدة لسه، فمفيش حاجة تتقرا. ده بيتحل من ناحية الإعداد مش من هنا." />
            </Card>
          ) : (
            <>

              {visibleSections.length === 0 ? (
                <Card>
                  <EmptyState art="generic" title="مفيش حقول ناقصة" description="كل الحقول في الكتالوج ليها قيمة ووسم." />
                </Card>
              ) : (
                visibleSections.map((section) => {
                  const secStat = stats.sections.find((s) => s.key === section.key);
                  return (
                    <Card
                      key={section.key}
                      title={section.label}
                      description={ratioWithLabel(secStat?.done ?? 0, secStat?.total ?? section.fields.length, "مكتمل")}
                    >
                      <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
                        {section.fields.map((f) => {
                          const row = rowMap.get(`${section.key}.${f.key}`);
                          const key = `${section.key}.${f.key}`;
                          const filled = isComplete(row);
                          const isOpen = openKey === key;
                          return (
                            <div key={key} style={{ display: "grid", gap: 6, borderTop: "1px solid var(--border-hair)", paddingTop: "var(--space-3)", minWidth: 0 }}>
                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                                <strong style={{ fontSize: "var(--text-13)", color: "var(--text-primary)" }}>{f.label}</strong>
                                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                                  <Badge tone={TAG_TONE[(row?.tag as Tag) ?? "MISSING"]}>{TAG_LABELS[(row?.tag as Tag) ?? "MISSING"]}</Badge>
                                  {row?.confidence ? <Badge tone="neutral">{CONFIDENCE_LABELS[row.confidence as Confidence]}</Badge> : null}
                                  {row?.version ? <Badge tone="neutral">{`إصدار ${toArabicDigits(String(row.version))}`}</Badge> : null}
                                  <Button kind="tertiary" onClick={() => setOpenKey(isOpen ? null : key)}>{isOpen ? "إغلاق" : "تعديل"}</Button>
                                </div>
                              </div>
                              <span style={{ fontSize: "var(--text-13)", color: filled ? "var(--text-secondary)" : "var(--text-muted)", lineHeight: 1.8, overflowWrap: "anywhere" }}>
                                {valuePreview(row?.value, f.type)}
                              </span>
                              {isOpen ? (
                                <div style={{ borderTop: "1px dashed var(--border-hair)", paddingTop: "var(--space-3)", marginTop: 4 }}>
                                  <FieldEditor
                                    field={f}
                                    row={row}
                                    saving={saving === f.key}
                                    projectId={projectId}
                                    sectionKey={section.key}
                                    onSave={(p) => void save(section, f, p)}
                                  />
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </Card>
                  );
                })
              )}

              {/* الاكتمال بعد الحقول، مش قبلها: اللي فاتح الشاشة عايز يكتب مش يقرا ملخص.
                  على الموبايل الكارت ده كان بياخد شاشتين قبل أول حقل. */}
              <Card title="الاكتمال" description="الرقم الكبير هو نسبة الحقول اللي حد يقدر يجاوبها النهارده — الباقي مستني نتايج حملات حقيقية.">
                <div style={{ display: "grid", gap: "var(--space-3)", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", minWidth: 0 }}>
                  <Metric label="الاكتمال (اللي يتعبّى دلوقتي)" value={`${toArabicDigits(String(stats.fillablePct))}%`} />
                  <Metric label="مكتمل من القابل للتعبئة" value={ratioText(stats.fillableDone, stats.fillableTotal)} />
                  <Metric label="بيستنى بيانات حملات" value={toArabicDigits(String(stats.waitsForCampaign))} />
                  <Metric label="الاكتمال الكلي" value={ratioText(stats.done, stats.total)} />
                </div>
                <div style={{ marginTop: "var(--space-3)" }}>
                  <Button kind="secondary" onClick={() => setOnlyMissing((v) => !v)}>
                    {onlyMissing ? "اعرض كل الحقول" : `اعرض الناقص بس (${toArabicDigits(String(missingCount))})`}
                  </Button>
                </div>
              </Card>
            </>
          )}
        </div>
      </Shell>
    </AuthGuard>
  );
}

function FieldEditor({ field, row, saving, onSave, projectId, sectionKey }: { field: FieldDef; row?: FieldRow; saving: boolean; projectId: string; sectionKey: string; onSave: (p: { value: unknown; tag: Tag; source: string; confidence: Confidence | null }) => void }) {
  const [text, setText] = useState("");
  const [items, setItems] = useState<Record<string, string>[]>([]);
  const [tag, setTag] = useState<Tag>("MISSING");
  const [source, setSource] = useState("");
  const [confidence, setConfidence] = useState<Confidence | "">("");
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Array<{ version: number; tag: string; source: string | null; reason: string | null; created_at: string }> | null>(null);

  useEffect(() => {
    const v = row?.value;
    if (field.type === "list") {
      setItems(Array.isArray(v) ? (v as Record<string, string>[]) : []);
      setText("");
    } else {
      setText(typeof v === "string" ? v : v ? JSON.stringify(v) : "");
      setItems([]);
    }
    setTag((row?.tag as Tag) ?? "MISSING");
    setSource(row?.source ?? "");
    setConfidence((row?.confidence as Confidence) ?? "");
  }, [row, field.type]);

  async function loadHistory() {
    try {
      const { data, error: readError } = await supabase()
        .from("brand_brain_versions")
        .select("version,tag,source,reason,created_at")
        .eq("project_id", projectId)
        .eq("section_key", sectionKey)
        .eq("field_key", field.key)
        .eq("item_key", "default")
        .order("version", { ascending: false })
        .limit(20);
      setHistory(readError ? [] : ((data as typeof history) ?? []));
    } catch {
      // The history panel is opened by a press. A throw used to leave it open on «بيحمّل» for good.
      setHistory([]);
    }
  }

  const value = field.type === "list" ? items : text;

  return (
    <div style={{ display: "grid", gap: "var(--space-3)", minWidth: 0 }}>
      <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>{field.question}</span>

      {field.type === "list" ? (
        <div style={{ display: "grid", gap: "var(--space-2)", minWidth: 0 }}>
          {items.length === 0 ? <span style={{ fontSize: "var(--text-13)", color: "var(--text-muted)" }}>مفيش صفوف. ضيف صف واملا اللي تعرفه.</span> : null}
          {items.map((item, i) => (
            <div key={i} style={{ display: "grid", gap: "var(--space-2)", border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", padding: "var(--space-3)", minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>{`صف ${toArabicDigits(String(i + 1))}`}</span>
                <Button kind="tertiary" onClick={() => setItems(items.filter((_, j) => j !== i))}>حذف</Button>
              </div>
              <div style={{ display: "grid", gap: "var(--space-2)", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", minWidth: 0 }}>
                {(field.columns ?? []).map((c) => (
                  <Input
                    key={c.key}
                    label={c.label}
                    value={item[c.key] ?? ""}
                    onChange={(next) => setItems(items.map((it, j) => (j === i ? { ...it, [c.key]: next } : it)))}
                  />
                ))}
              </div>
            </div>
          ))}
          <div><Button kind="secondary" onClick={() => setItems([...items, {}])}>ضيف صف</Button></div>
        </div>
      ) : field.type === "longtext" ? (
        <Textarea label={field.label} rows={5} value={text} onChange={setText} placeholder={field.question} />
      ) : (
        <Input label={field.label} value={text} onChange={setText} placeholder={field.question} />
      )}

      <div style={{ display: "grid", gap: "var(--space-2)", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", alignItems: "end", minWidth: 0 }}>
        <Select label="الوسم" value={tag} onChange={(next) => setTag(next as Tag)} options={(Object.keys(TAG_LABELS) as Tag[]).map((t) => ({ value: t, label: TAG_LABELS[t] }))} />
        <Select
          label="درجة الثقة"
          value={confidence}
          onChange={(next) => setConfidence(next as Confidence | "")}
          options={[{ value: "", label: "مش محددة" }, ...(Object.keys(CONFIDENCE_LABELS) as Confidence[]).map((c) => ({ value: c, label: CONFIDENCE_LABELS[c] }))]}
        />
        <Input label="المصدر (مطلوب لحقيقة)" value={source} onChange={setSource} placeholder="مثال: تقرير ميتا 3 ديسمبر" />
      </div>

      {/* الزر كان مفعّل والضغط مابيعملش حاجة: `validateWrite` بترجّع الأسباب، والسبب كان بيروح لبانر
          فوق الصفحة — بعيد عن الزرار اللي اتضغط. دلوقتي الزر مقفول بسبب مكتوب جنبه. */}
      {(() => {
        // نفس شروط الخادم + درجة الثقة: `bb_write` بيرفض من غيرها، والزر كان بيسيب الضغط يوصل لرفض
        // بعيد عن الحقل. السبب هنا، والزر مقفول بيه.
        const problems = [...validateWrite({ tag, source: source || null, value }), ...(confidence ? [] : ["اختار درجة الثقة — الحقل مابيتحفظش من غيرها."])];
        return (
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Button
                disabled={saving || problems.length > 0}
                title={problems.length ? problems[0] : undefined}
                onClick={() => onSave({ value, tag, source, confidence: confidence || null })}
              >
                {saving ? "بيحفظ…" : "حفظ"}
              </Button>
              {problems.length ? <ErrorLine>{problems[0]}</ErrorLine> : null}
              <Button kind="tertiary" onClick={() => { setShowHistory((v) => !v); if (!showHistory) void loadHistory(); }}>السجل</Button>
            </div>
          </div>
        );
      })()}

      {showHistory ? (
        <div style={{ border: "1px solid var(--border-hair)", borderRadius: "var(--radius-field)", padding: "var(--space-3)", minWidth: 0 }}>
          {history === null ? (
            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>بيتحمّل…</span>
          ) : history.length === 0 ? (
            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)" }}>مفيش إصدارات للحقل ده بعد.</span>
          ) : (
            <ul style={{ display: "grid", gap: 6, margin: 0, padding: 0, listStyle: "none" }}>
              {history.map((h) => (
                <li key={h.version} style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: "var(--text-xs)", color: "var(--text-muted)", lineHeight: 1.8 }}>
                  <strong style={{ color: "var(--text-primary)" }}>{`إصدار ${toArabicDigits(String(h.version))}`}</strong>
                  <span>{TAG_LABELS[(h.tag as Tag) ?? "MISSING"]}</span>
                  {h.source ? <span>{`· مصدر: ${h.source}`}</span> : null}
                  {h.reason ? <span>{`· ${h.reason}`}</span> : null}
                  <span>{`· ${new Date(h.created_at).toLocaleString("ar-EG-u-nu-latn")}`}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default function Page() {
  return (
    <AuthGuard>
      <Suspense fallback={<Shell title="البراند برين"><Skeleton height={160} /></Shell>}>
        <BrandBrain />
      </Suspense>
    </AuthGuard>
  );
}
