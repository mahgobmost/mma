"use client";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/auth-guard";
import { Shell } from "@/components/shell";
import { supabase } from "@/lib/supabase";
import { BRAND_BRAIN_SECTIONS, type FieldDef } from "@/lib/brand-brain/catalog";
import { completeness, missingFields, validateWrite, type FieldRow, type Tag, type Confidence, TAG_LABELS, CONFIDENCE_LABELS } from "@/lib/brand-brain/rules";

type Project = { id: string; product_name: string; country: string; status: string };

function BrandBrain() {
  const params = useSearchParams();
  const projectId = params.get("id") ?? "";
  const [project, setProject] = useState<Project | null>(null);
  const [rows, setRows] = useState<FieldRow[]>([]);
  const [active, setActive] = useState(BRAND_BRAIN_SECTIONS[0]?.key ?? "company");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!projectId) return;
    const sb = supabase();
    const { data: p } = await sb.from("projects").select("id,product_name,country,status").eq("id", projectId).maybeSingle();
    const { data: f, error } = await sb.from("brand_brain_fields").select("section_key,field_key,item_key,value,tag,source,confidence").eq("project_id", projectId);
    if (error) setError("مقدرناش نقرأ البراند برين.");
    setProject(p as Project | null);
    setRows((f ?? []) as FieldRow[]);
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => completeness(rows), [rows]);
  const missing = useMemo(() => missingFields(rows), [rows]);
  const section = BRAND_BRAIN_SECTIONS.find((s) => s.key === active) ?? BRAND_BRAIN_SECTIONS[0];

  async function save(field: FieldDef, payload: { value: unknown; tag: Tag; source: string; confidence: Confidence | null }) {
    if (!section) return;
    const errors = validateWrite({ tag: payload.tag, source: payload.source || null, value: payload.value });
    if (errors.length) { setError(errors.join(" · ")); return; }
    setError(null); setSaving(field.key);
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
    if (error) setError(error.message.includes("tag_promotion_requires_approval") ? "ترقية الوسم لـFACT محتاجة موافقة معتمدة أولًا." : error.message);
    else load();
  }

  if (!projectId) return <p className="p-6 text-sm text-muted">اختار مشروع من الداشبورد.</p>;
  if (!section) return <p className="p-6 text-sm text-muted">الكتالوج فاضي.</p>;

  return (
    <Shell title={project ? `البراند برين — ${project.product_name}` : "البراند برين"}>
      {error && <p className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30">{error}</p>}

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
        <nav className="card h-fit border-line bg-white p-2 text-sm dark:bg-surface">
          {stats.sections.map((s) => (
            <button key={s.key} onClick={() => setActive(s.key)}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-right ${active === s.key ? "bg-accent/15 text-accent" : "hover:bg-black/5 dark:hover:bg-white/5"}`}>
              <span>{s.label}</span><span className="text-xs text-muted">{s.done}/{s.total}</span>
            </button>
          ))}
        </nav>

        <div className="flex flex-col gap-3">
          {section.fields.map((f) => {
            const row = rows.find((r) => r.section_key === section.key && r.field_key === f.key && r.item_key === "default");
            return <FieldCard key={f.key} field={f} row={row} saving={saving === f.key} onSave={(p) => save(f, p)} />;
          })}
        </div>
      </div>

      <section className="card mt-6 border-line bg-white p-4 dark:bg-surface">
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

function FieldCard({ field, row, saving, onSave }: { field: FieldDef; row?: FieldRow; saving: boolean; onSave: (p: { value: unknown; tag: Tag; source: string; confidence: Confidence | null }) => void }) {
  const [value, setValue] = useState<string>(() => (typeof row?.value === "string" ? row.value : row?.value ? JSON.stringify(row.value) : ""));
  const [tag, setTag] = useState<Tag>((row?.tag as Tag) ?? "MISSING");
  const [source, setSource] = useState(row?.source ?? "");
  const [confidence, setConfidence] = useState<Confidence | "">((row?.confidence as Confidence) ?? "");

  useEffect(() => {
    setValue(typeof row?.value === "string" ? row.value : row?.value ? JSON.stringify(row.value) : "");
    setTag((row?.tag as Tag) ?? "MISSING");
    setSource(row?.source ?? "");
    setConfidence((row?.confidence as Confidence) ?? "");
  }, [row]);

  return (
    <div className="card border-line bg-white p-4 dark:bg-surface">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{field.label}</h3>
        <span className="text-xs text-muted">{TAG_LABELS[tag]}{row?.confidence ? ` · ثقة ${CONFIDENCE_LABELS[row.confidence]}` : ""}</span>
      </div>
      {field.type === "longtext" ? (
        <textarea className="field-input min-h-24" value={value} onChange={(e) => setValue(e.target.value)} placeholder={field.question} />
      ) : (
        <input className="field-input" value={value} onChange={(e) => setValue(e.target.value)} placeholder={field.question} />
      )}
      <div className="mt-2 grid gap-2 md:grid-cols-[1fr_1fr_1.4fr_auto]">
        <select className="field-input" value={tag} onChange={(e) => setTag(e.target.value as Tag)}>
          {(Object.keys(TAG_LABELS) as Tag[]).map((t) => <option key={t} value={t}>{TAG_LABELS[t]}</option>)}
        </select>
        <select className="field-input" value={confidence} onChange={(e) => setConfidence(e.target.value as Confidence | "")}>
          <option value="">درجة الثقة</option>
          {(Object.keys(CONFIDENCE_LABELS) as Confidence[]).map((c) => <option key={c} value={c}>{CONFIDENCE_LABELS[c]}</option>)}
        </select>
        <input className="field-input" placeholder="المصدر (مطلوب لحقيقة)" value={source} onChange={(e) => setSource(e.target.value)} />
        <button disabled={saving} onClick={() => onSave({ value, tag, source, confidence: confidence || null })}
          className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-ink disabled:opacity-50">
          {saving ? "بيحفظ…" : "حفظ"}
        </button>
      </div>
    </div>
  );
}

export default function Page() {
  return <AuthGuard><Suspense fallback={<p className="p-6 text-sm text-muted">بيتحمّل…</p>}><BrandBrain /></Suspense></AuthGuard>;
}
