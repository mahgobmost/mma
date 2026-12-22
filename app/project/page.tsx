"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import {
  completeness,
  missingFields,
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

function BrandBrain() {
  const params = useSearchParams();
  const projectId = params.get("id") ?? "";
  const [project, setProject] = useState<Project | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [rows, setRows] = useState<FieldRow[]>([]);
  const [active, setActive] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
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
    setActive((prev) => prev || built[0]?.key || "");
    setLoading(false);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  const sectionLikes: SectionLike[] = useMemo(
    () => sections.map((s) => ({ key: s.key, label: s.label, fields: s.fields.map((f) => ({ key: f.key, label: f.label, question: f.question })) })),
    [sections],
  );
  const stats = useMemo(() => completeness(rows, sectionLikes), [rows, sectionLikes]);
  const missing = useMemo(() => missingFields(rows, sectionLikes), [rows, sectionLikes]);
  const section = sections.find((s) => s.key === active) ?? sections[0];

  async function save(field: FieldDef, payload: { value: unknown; tag: Tag; source: string; confidence: Confidence | null }) {
    if (!section) return;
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
  if (error && !project) return <Shell title="البراند برين"><p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30">{error}</p></Shell>;
  if (sections.length === 0) return <Shell title="البراند برين"><p className="text-sm text-muted">كتالوج البراند برين مش متسجل في القاعدة. طبّق ميجريشن الـseed.</p></Shell>;

  return (
    <Shell title={project ? `البراند برين — ${project.product_name}` : "البراند برين"} actions={<Link href={`/run/?id=${projectId}`} className="btn btn-ghost">التشغيل</Link>}>
      {error && <p className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30">{error}</p>}
      {notice && <p className="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">{notice}</p>}
      {promotion && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <span>«{promotion.label}» فيه وسم استنتاج أو افتراض، وترقيته لحقيقة محتاجة موافقة معتمدة.</span>
          <button onClick={requestPromotion} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-ink">اطلب موافقة على الترقية</button>
        </div>
      )}

      <div className="card mb-4 border-line bg-white p-4 dark:bg-surface">
        <div className="flex items-center justify-between text-sm">
          <span>اكتمال البراند برين</span>
          <span className="font-semibold">{stats.pct}% <span className="text-muted">({stats.done}/{stats.total})</span></span>
        </div>
        <div className="mt-2 h-2 w-full rounded-full bg-black/10 dark:bg-white/10">
          <div className="h-2 rounded-full bg-accent" style={{ width: `${stats.pct}%` }} />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[220px_1fr]">
        <nav className="card -mx-1 flex h-fit gap-1 overflow-x-auto p-2 text-sm lg:sticky lg:top-20 lg:mx-0 lg:block">
          {stats.sections.map((s) => (
            <button key={s.key} onClick={() => setActive(s.key)}
              className={`flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-right lg:w-full ${active === s.key ? "bg-accent/15 text-accent" : "hover:bg-black/5 dark:hover:bg-white/5"}`}>
              <span>{s.label}</span><span className="text-xs text-muted">{s.done}/{s.total}</span>
            </button>
          ))}
        </nav>

        <div className="flex flex-col gap-2">
          {section?.fields.map((f) => {
            const row = rows.find((r) => r.section_key === section.key && r.field_key === f.key && r.item_key === "default");
            return <FieldCard key={f.key} field={f} row={row} projectId={projectId} sectionKey={section.key} saving={saving === f.key} onSave={(p) => save(f, p)} />;
          })}
        </div>
      </div>

      <section className="card mt-6 p-4">
        <h2 className="mb-2 font-semibold">الناقص ({missing.length})</h2>
        {missing.length === 0 ? <p className="text-sm text-accent">كل الحقول مكتملة.</p> : (
          <ul className="space-y-2 text-sm">
            {missing.map((m, i) => (
              <li key={i} className="rounded-lg border border-line p-2">
                <span className="text-muted">{m.section} · {m.label}:</span> {m.question}
              </li>
            ))}
          </ul>
        )}
      </section>
    </Shell>
  );
}

function FieldCard({ field, row, saving, onSave, projectId, sectionKey }: { field: FieldDef; row?: FieldRow; saving: boolean; projectId: string; sectionKey: string; onSave: (p: { value: unknown; tag: Tag; source: string; confidence: Confidence | null }) => void }) {
  const [text, setText] = useState("");
  const [items, setItems] = useState<Record<string, string>[]>([]);
  const [tag, setTag] = useState<Tag>("MISSING");
  const [source, setSource] = useState("");
  const [confidence, setConfidence] = useState<Confidence | "">("");
  const [showHistory, setShowHistory] = useState(false);
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<Array<{ version: number; tag: string; source: string | null; reason: string | null; created_at: string; value: unknown }> | null>(null);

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
    if (row) setOpen(true);
  }, [row, field.type]);

  async function loadHistory() {
    const { data, error } = await supabase()
      .from("brand_brain_versions")
      .select("version,tag,source,reason,created_at,value")
      .eq("project_id", projectId)
      .eq("section_key", sectionKey)
      .eq("field_key", field.key)
      .eq("item_key", "default")
      .order("version", { ascending: false })
      .limit(20);
    setHistory(error ? [] : ((data as typeof history) ?? []));
  }

  const value = field.type === "list" ? items : text;
  const filled = !!row;

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="group w-full rounded-xl border border-dashed border-line bg-white/60 px-3 py-2.5 text-right transition hover:border-accent dark:bg-surface/40">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">{field.label}</span>
          <span className={`chip text-[11px] ${filled ? "border-accent/40 text-accent" : "text-muted"}`}>{filled ? TAG_LABELS[(row?.tag as Tag) ?? "MISSING"] : "ناقص"}</span>
        </div>
        <p className="mt-0.5 text-xs text-muted">{field.question}</p>
      </button>
    );
  }

  return (
    <div className="card p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">{field.label}</h3>
          <span className={`chip text-[11px] ${filled ? "border-accent/40 text-accent" : "text-muted"}`}>{TAG_LABELS[(row?.tag as Tag) ?? "MISSING"]}</span>
          {confidence && <span className="text-[11px] text-muted">ثقة {CONFIDENCE_LABELS[confidence]}</span>}
          {row?.source && <span className="text-[11px] text-muted">· له مصدر</span>}
          {row?.version ? <span className="text-[11px] text-muted">· إصدار {row.version}</span> : null}
        </div>
        <button onClick={() => setOpen(false)} className="text-[11px] text-muted hover:text-accent">طيّ</button>
      </div>

      {field.type === "list" ? (
        <div className="flex flex-col gap-2">
          {items.length === 0 && <p className="text-xs text-muted">مفيش صفوف. ضيف صف واملا اللي تعرفه.</p>}
          {items.map((item, i) => (
            <div key={i} className="rounded-lg border border-line p-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs text-muted">صف {i + 1}</span>
                <button onClick={() => setItems(items.filter((_, j) => j !== i))} className="text-xs text-red-500">حذف</button>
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
          <button onClick={() => setItems([...items, {}])} className="btn btn-ghost self-start">+ ضيف صف</button>
        </div>
      ) : field.type === "longtext" ? (
        <textarea className="field-input min-h-20" value={text} onChange={(e) => setText(e.target.value)} placeholder={field.question} />
      ) : (
        <input className="field-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={field.question} />
      )}

      <div className="mt-2 grid gap-2 md:grid-cols-[7rem_7rem_1fr_auto_auto]">
        <select className="field-input !py-1.5 text-xs" value={tag} onChange={(e) => setTag(e.target.value as Tag)}>
          {(Object.keys(TAG_LABELS) as Tag[]).map((t) => <option key={t} value={t}>{TAG_LABELS[t]}</option>)}
        </select>
        <select className="field-input !py-1.5 text-xs" value={confidence} onChange={(e) => setConfidence(e.target.value as Confidence | "")}>
          <option value="">درجة الثقة</option>
          {(Object.keys(CONFIDENCE_LABELS) as Confidence[]).map((c) => <option key={c} value={c}>{CONFIDENCE_LABELS[c]}</option>)}
        </select>
        <input className="field-input !py-1.5 text-xs" placeholder="المصدر (مطلوب لحقيقة)" value={source} onChange={(e) => setSource(e.target.value)} />
        <button disabled={saving} onClick={() => onSave({ value, tag, source, confidence: confidence || null })} className="btn btn-primary">
          {saving ? "بيحفظ…" : "حفظ"}
        </button>
        <button onClick={() => { setShowHistory((v) => !v); if (!showHistory) loadHistory(); }} className="btn btn-ghost">السجل</button>
      </div>

      {showHistory && (
        <div className="mt-2 rounded-lg border border-line p-2 text-xs">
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
