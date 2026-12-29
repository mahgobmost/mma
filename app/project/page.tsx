"use client";
import { Suspense, Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import {
  completeness,
  isComplete,
  readableDbError,
  validateWrite,
  TAG_LABELS,
  CONFIDENCE_LABELS,
  type Confidence,
  type FieldRow,
  type SectionLike,
  type Tag,
} from "@/lib/brand-brain/rules";

type FieldDef = { key: string; label: string; type: string; question: string; columns: { key: string; label: string }[] | null };
type Section = { key: string; label: string; fields: FieldDef[] };
type Project = { id: string; product_name: string; country: string; status: string };

const TAG_TONE: Record<Tag, string> = { FACT: "ok", INFERENCE: "warn", ASSUMPTION: "warn", MISSING: "" };

function valuePreview(v: unknown, type: string): string {
  if (v === null || v === undefined) return "—";
  if (type === "list" && Array.isArray(v)) return `${v.length} صف`;
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > 120 ? `${s.slice(0, 120)}…` : s;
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
    if (pRes.error) setError(readableDbError(pRes.error.message));
    else if (!pRes.data) setError("المشروع مش موجود أو مش من حقك تشوفه.");
    // The catalogue of fields is the screen. A failed read used to leave `defs` empty, so every
    // section rendered with no fields and the completeness read 0% — "the brain is empty" printed
    // for a database that was simply not read.
    if (defRes.error) setError(readableDbError(defRes.error.message));
    if (secRes.error) setError(readableDbError(secRes.error.message));
    if (rowRes.error) setError(readableDbError(rowRes.error.message));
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

  useEffect(() => { load(); }, [load]);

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
    const { error } = await supabase().rpc("bb_write", {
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
    if (error) {
      setError(readableDbError(error.message));
      if (error.message.includes("tag_promotion_requires_approval")) {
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
    const { error } = await supabase().from("approvals").insert({
      project_id: projectId,
      type: "tag_promotion",
      status: "pending",
      payload: { field: `${promotion.section}.${promotion.field}.default`, note: `ترقية وسم «${promotion.label}» لحقيقة` },
    });
    if (error) { setError(error.message); return; }
    setNotice("اتسجل طلب الموافقة. افتح شاشة الموافقات واعتمده، وبعدها تقدر ترقّي الوسم.");
    setPromotion(null);
  }

  if (!projectId) return <Shell title="البراند برين"><p className="text-sm text-muted">اختار مشروع من الداشبورد.</p></Shell>;
  if (loading) return <Shell title="البراند برين"><p className="text-sm text-muted">بيتحمّل…</p></Shell>;
  if (error && !project) return <Shell title="البراند برين"><p className="text-sm" style={{ color: "var(--destructive)" }}>{error}</p></Shell>;
  if (sections.length === 0) return <Shell title="البراند برين"><p className="text-sm text-muted">كتالوج البراند برين مش متسجل في القاعدة. طبّق ميجريشن الـseed.</p></Shell>;

  const visibleSections = onlyMissing
    ? sections
        .map((s) => ({ ...s, fields: s.fields.filter((f) => !isComplete(rowMap.get(`${s.key}.${f.key}`))) }))
        .filter((s) => s.fields.length > 0)
    : sections;

  return (
    <Shell
      title={project ? `البراند برين — ${project.product_name}` : "البراند برين"}
      actions={<Link href={`/run/?id=${projectId}`} className="btn">التشغيل</Link>}
    >
      {error && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--danger-line)", background: "var(--danger-soft)", color: "var(--destructive)" }}>{error}</p>}
      {notice && <p className="mb-4 border px-3 py-2 text-sm" style={{ borderColor: "var(--success-line)", background: "var(--success-soft)", color: "var(--success)" }}>{notice}</p>}
      {promotion && (
        <div className="mb-4 flex flex-wrap items-center gap-3 border px-3 py-2 text-sm" style={{ borderColor: "var(--warning-line)", background: "var(--warning-soft)", color: "var(--foreground)" }}>
          <span>«{promotion.label}» وسمه استنتاج أو افتراض، وترقيته لحقيقة محتاجة موافقة معتمدة.</span>
          <button onClick={requestPromotion} className="btn">اطلب موافقة على الترقية</button>
        </div>
      )}

      <section className="mb-8 grid grid-cols-2 gap-px border border-line bg-[var(--border)] sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
        {[
          // The headline number is the share of the fields a person can answer today: the rest
          // wait for real campaign results and nobody can fill them on day one.
          { label: "الاكتمال (اللي يتعبّى دلوقتي)", value: `${stats.fillablePct}%` },
          { label: "مكتمل من القابل للتعبئة", value: `${stats.fillableDone} / ${stats.fillableTotal}` },
          { label: "بيستنى بيانات حملات", value: `${stats.waitsForCampaign}` },
          { label: "الاكتمال الكلي", value: `${stats.done} / ${stats.total}` },
        ].map((s) => (
          <div key={s.label} className="bg-[var(--card)] px-4 py-3">
            <div className="stat-label">{s.label}</div>
            <div className="stat-value mt-1 text-2xl">{s.value}</div>
          </div>
        ))}
      </section>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {stats.total} حقل في {sections.length} أقسام · كل تعديل بيتسجل كإصدار جديد ومش بيتكتب فوق القديم.
        </p>
        <button onClick={() => setOnlyMissing((v) => !v)} className="btn btn-quiet" aria-pressed={onlyMissing}>
          {onlyMissing ? "اعرض كل الحقول" : `اعرض الناقص بس (${missingCount})`}
        </button>
      </div>

      <div className="border border-line">
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: "30%" }}>الحقل</th>
              <th>القيمة</th>
              <th style={{ width: "6.5rem" }}>الوسم</th>
              <th style={{ width: "5rem" }}>الثقة</th>
              <th style={{ width: "7rem" }}>الإصدار</th>
              <th style={{ width: "4rem" }}>تعديل</th>
            </tr>
          </thead>
          {visibleSections.map((section) => {
            const secStat = stats.sections.find((s) => s.key === section.key);
            return (
              <tbody key={section.key}>
                <tr>
                  <th colSpan={6} className="border-b border-t border-line bg-[var(--background)] px-3.5 py-2 text-start">
                    <span className="text-sm font-semibold">{section.label}</span>
                    <span className="ms-2 text-xs text-muted">{secStat?.done ?? 0}/{secStat?.total ?? section.fields.length}</span>
                  </th>
                </tr>
                {section.fields.map((f) => {
                  const row = rowMap.get(`${section.key}.${f.key}`);
                  const key = `${section.key}.${f.key}`;
                  const filled = isComplete(row);
                  const isOpen = openKey === key;
                  return (
                    <Fragment key={key}>
                      <tr onClick={() => setOpenKey(isOpen ? null : key)} className="cursor-pointer hover:bg-[var(--background)]" data-open={isOpen}>
                        <td>
                          <span className="font-medium">{f.label}</span>
                          <span className="ms-2 text-xs text-muted">{f.key}</span>
                          <span className="field-question text-xs text-muted">{f.question}</span>
                        </td>
                        <td className="col-value text-muted">{filled ? valuePreview(row?.value, f.type) : "—"}</td>
                        <td>
                          <span className="status" data-tone={TAG_TONE[(row?.tag as Tag) ?? "MISSING"]}>
                            {TAG_LABELS[(row?.tag as Tag) ?? "MISSING"]}
                          </span>
                        </td>
                        <td className="col-confidence text-xs text-muted">{row?.confidence ? CONFIDENCE_LABELS[row.confidence as Confidence] : "—"}</td>
                        <td className="col-version text-xs text-muted tabular">{row?.version ? `v${row.version}` : "—"}</td>
                        <td className="text-end">
                          <span className="text-xs text-muted">{isOpen ? "إغلاق" : "تعديل"}</span>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={6} className="bg-[var(--background)]">
                            <FieldEditor
                              field={f}
                              row={row}
                              saving={saving === f.key}
                              projectId={projectId}
                              sectionKey={section.key}
                              onSave={(p) => save(section, f, p)}
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            );
          })}
        </table>
        {visibleSections.length === 0 && (
          <div className="empty m-4">
            <p className="empty-title">مفيش حقول ناقصة</p>
            <p className="empty-hint">كل الحقول في الكتالوج ليها قيمة ووسم.</p>
          </div>
        )}
      </div>
    </Shell>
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
    const { data, error } = await supabase()
      .from("brand_brain_versions")
      .select("version,tag,source,reason,created_at")
      .eq("project_id", projectId)
      .eq("section_key", sectionKey)
      .eq("field_key", field.key)
      .eq("item_key", "default")
      .order("version", { ascending: false })
      .limit(20);
    setHistory(error ? [] : ((data as typeof history) ?? []));
  }

  const value = field.type === "list" ? items : text;

  return (
    <div className="px-1 py-3">
      <p className="mb-2 text-xs text-muted">{field.question}</p>

      {field.type === "list" ? (
        <div className="flex flex-col gap-2">
          {items.length === 0 && <p className="text-xs text-muted">مفيش صفوف. ضيف صف واملا اللي تعرفه.</p>}
          {items.map((item, i) => (
            <div key={i} className="border border-line p-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs text-muted">صف {i + 1}</span>
                <button onClick={() => setItems(items.filter((_, j) => j !== i))} className="btn btn-quiet btn-danger">حذف</button>
              </div>
              <div className="grid gap-1 md:grid-cols-2">
                {(field.columns ?? []).map((c) => (
                  <input key={c.key} className="field-input text-xs" placeholder={c.label}
                    value={item[c.key] ?? ""}
                    onChange={(e) => setItems(items.map((it, j) => (j === i ? { ...it, [c.key]: e.target.value } : it)))} />
                ))}
              </div>
            </div>
          ))}
          <button onClick={() => setItems([...items, {}])} className="btn self-start">ضيف صف</button>
        </div>
      ) : field.type === "longtext" ? (
        <textarea className="field-input min-h-20" value={text} onChange={(e) => setText(e.target.value)} placeholder={field.question} />
      ) : (
        <input className="field-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={field.question} />
      )}

      <div className="mt-3 grid gap-2 md:grid-cols-[7rem_7rem_1fr_auto_auto]">
        <select className="field-input !py-1.5 text-xs" value={tag} onChange={(e) => setTag(e.target.value as Tag)} aria-label="الوسم">
          {(Object.keys(TAG_LABELS) as Tag[]).map((t) => <option key={t} value={t}>{TAG_LABELS[t]}</option>)}
        </select>
        <select className="field-input !py-1.5 text-xs" value={confidence} onChange={(e) => setConfidence(e.target.value as Confidence | "")} aria-label="درجة الثقة">
          <option value="">درجة الثقة</option>
          {(Object.keys(CONFIDENCE_LABELS) as Confidence[]).map((c) => <option key={c} value={c}>{CONFIDENCE_LABELS[c]}</option>)}
        </select>
        <input className="field-input !py-1.5 text-xs" placeholder="المصدر (مطلوب لحقيقة)" value={source} onChange={(e) => setSource(e.target.value)} />
        <button disabled={saving} onClick={() => onSave({ value, tag, source, confidence: confidence || null })} className="btn btn-primary">
          {saving ? "بيحفظ…" : "حفظ"}
        </button>
        <button onClick={() => { setShowHistory((v) => !v); if (!showHistory) loadHistory(); }} className="btn btn-quiet">السجل</button>
      </div>

      {showHistory && (
        <div className="mt-2 border border-line p-2 text-xs">
          {history === null ? <span className="text-muted">بيتحمّل…</span> : history.length === 0 ? <span className="text-muted">مفيش إصدارات لهذا الحقل بعد.</span> : (
            <ul className="space-y-1">
              {history.map((h) => (
                <li key={h.version} className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">إصدار {h.version}</span>
                  <span className="text-muted">{TAG_LABELS[(h.tag as Tag) ?? "MISSING"]}</span>
                  {h.source && <span className="text-muted">· مصدر: {h.source}</span>}
                  {h.reason && <span className="text-muted">· {h.reason}</span>}
                  <span className="text-muted">· {new Date(h.created_at).toLocaleString("ar-EG")}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return <AuthGuard><Suspense fallback={<p className="p-6 text-sm text-muted">بيتحمّل…</p>}><BrandBrain /></Suspense></AuthGuard>;
}
