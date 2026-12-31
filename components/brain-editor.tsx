"use client";
// Writing the brand brain by hand.
//
// The brain is what every screen reads, and until now it could only be filled by pulling a live site
// or approving a proposal — there was no way to type a value in. The ten fields that decide whether a
// page can be built at all come first; the rest of the catalogue is behind «متقدم».
//
// A merchant types a product name and a price. She does not type JSON, so a list field is drawn as
// the columns it actually has — name, price, before-discount — and the array is assembled here. Every
// write goes through `bb_write`, the one sanctioned path, tagged as written by the owner.
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { BRAND_BRAIN_SECTIONS } from "@/lib/brand-brain/catalog";
import { humanError } from "@/lib/ui/error-text";

type Values = Record<string, unknown>;
type Row = Record<string, string>;
type Rows = Record<string, Row[]>;

type ListField = { key: string; label: string; columns: Array<{ key: string; label: string }> };

const CORE: Array<{ key: string; label: string; hint: string; multiline?: boolean }> = [
  { key: "company.brand_name", label: "اسم البراند", hint: "الاسم اللي بيظهر للعميل" },
  { key: "company.website", label: "رابط المتجر", hint: "اللينك اللي بيشتري منه" },
  { key: "audience.persona", label: "الجمهور", hint: "مين العميل الأساسي بسلوكه", multiline: true },
  { key: "audience.pains", label: "أكبر الآلام", hint: "أهم 5 آلام، واحد في كل سطر", multiline: true },
  { key: "offers.offers", label: "العرض", hint: "العرض اللي بيتباع فعلًا", multiline: true },
  { key: "offers.guarantees", label: "الضمان", hint: "استبدال، إرجاع، ضمان" },
  { key: "market.logistics_reality", label: "الشحن", hint: "بيتشحن إزاي، بكام، وفي كام يوم" },
  { key: "messaging.core_message", label: "الرسالة الأساسية", hint: "الوعد اللي الصفحة لازم تقوله", multiline: true },
  { key: "strategy.brand_promise", label: "وعد البراند", hint: "الوعد اللي تقدر تنفذه دايمًا" },
];

/** The product row a merchant actually fills: what it is, what it costs, what it cost before. */
const PRODUCT_COLUMNS = [
  { key: "name", label: "اسم المنتج" },
  { key: "price", label: "السعر" },
  { key: "was_price", label: "قبل الخصم" },
];

/** The one list field that sits with the key fields: the product row itself. */
const PRODUCTS_FIELD: ListField = { key: "products.products", label: "المنتجات", columns: PRODUCT_COLUMNS };

function asInput(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

/** What a stored value means as list items, so a draft can be compared with it. */
function toItems(value: unknown): unknown[] {
  const parsed = typeof value === "string" && (value.trim().startsWith("[") || value.trim().startsWith("{"))
    ? (() => { try { return JSON.parse(value) as unknown; } catch { return null; } })()
    : value;
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === "object") return [parsed];
  if (typeof value === "string" && value.trim()) return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return [];
}

function toRows(value: unknown, columns: Array<{ key: string }>): Row[] {
  // The brain stores a list as an array, as the JSON text of one, or as a single object when the
  // merchant only ever filled one product. All three are one row on this screen; showing empty cells
  // over a value that exists would be the screen lying about the brain.
  let items: unknown[] = [];
  const parsed = typeof value === "string" && value.trim().startsWith("{") || typeof value === "string" && value.trim().startsWith("[")
    ? (() => {
        try {
          return JSON.parse(value) as unknown;
        } catch {
          return null;
        }
      })()
    : value;
  if (Array.isArray(parsed)) items = parsed;
  else if (parsed && typeof parsed === "object") items = [parsed];
  else if (typeof value === "string" && value.trim()) {
    // A list saved as text is still a list: one row per line, one cell per column, split on the
    // arrow the stage contracts write. Reading it as "no rows" showed an empty table over a value
    // that existed — the screen lying about the brain.
    const keys = columns.map((column) => column.key);
    items = value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const cells = line.split("\u2190").map((cell) => cell.trim());
        const row: Record<string, string> = {};
        keys.forEach((key, index) => { row[key] = cells[index] ?? ""; });
        return row;
      });
  }
  const rows = items
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const record = item as Record<string, unknown>;
      const row: Row = {};
      for (const [key, cell] of Object.entries(record)) row[key] = cell === null || cell === undefined ? "" : String(cell);
      return row;
    });
  return rows.length ? rows : [Object.fromEntries(columns.map((column) => [column.key, ""]))];
}

type SectionRow = { key: string; label: string; order_no: number };
type DefRow = {
  section_key: string;
  field_key: string;
  label: string;
  field_type: string;
  missing_question: string;
  columns: Array<{ key: string; label: string }> | null;
  order_no: number;
};
export type CatalogueField = {
  key: string;
  label: string;
  type: string;
  question: string;
  columns: Array<{ key: string; label: string }>;
};
export type Catalogue = Array<{ key: string; label: string; fields: CatalogueField[] }>;

/** The same shape the screen draws, built from the database rows. */
export function buildCatalogue(sections: SectionRow[], defs: DefRow[]): Catalogue {
  return [...sections]
    .sort((a, b) => a.order_no - b.order_no)
    .map((section) => ({
      key: section.key,
      label: section.label,
      fields: defs
        .filter((def) => def.section_key === section.key)
        .sort((a, b) => a.order_no - b.order_no)
        .map((def) => ({
          key: `${def.section_key}.${def.field_key}`,
          label: def.label,
          type: def.field_type,
          question: def.missing_question,
          columns: def.field_key === "products" ? PRODUCT_COLUMNS : (def.columns ?? []),
        })),
    }))
    .filter((section) => section.fields.length > 0);
}

/** What the screen draws when the catalogue read fails: the same sections the code carries. */
const FALLBACK_CATALOGUE: Catalogue = BRAND_BRAIN_SECTIONS.map((section) => ({
  key: section.key,
  label: section.label,
  fields: section.fields.map((field) => ({
    key: `${section.key}.${field.key}`,
    label: field.label,
    type: field.type,
    question: field.question,
    columns: field.key === "products" ? PRODUCT_COLUMNS : (field.columns ?? []),
  })),
}));

export function BrainEditor({ projectId }: { projectId: string }) {
  const [values, setValues] = useState<Values>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<Rows>({});
  const [tags, setTags] = useState<Record<string, string>>({});
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The catalogue the screen draws comes from the database, not from a list in this file: a field
  // added by a migration has to appear here without anyone remembering to edit two places. The
  // TypeScript catalogue is the fallback for a read that fails, so the screen never goes blank.
  const [catalogue, setCatalogue] = useState<Catalogue>(FALLBACK_CATALOGUE);

  const load = useCallback(async () => {
    if (!projectId) return;
    const { data: project } = await supabase().from("projects").select("workspace_id").eq("id", projectId).maybeSingle();
    const [sectionRows, defRows] = await Promise.all([
      supabase().from("brand_brain_sections").select("key,label,order_no").order("order_no"),
      supabase().from("brand_brain_field_defs").select("section_key,field_key,label,field_type,missing_question,columns,order_no").order("order_no"),
    ]);
    let drawn: Catalogue = FALLBACK_CATALOGUE;
    if (!sectionRows.error && !defRows.error && (sectionRows.data ?? []).length) {
      drawn = buildCatalogue((sectionRows.data ?? []) as SectionRow[], (defRows.data ?? []) as DefRow[]);
      setCatalogue(drawn);
    }
    setWorkspaceId(((project as { workspace_id?: string } | null)?.workspace_id) ?? null);
    const { data, error: readError } = await supabase()
      .from("brand_brain_fields")
      .select("section_key,field_key,value,tag")
      .eq("project_id", projectId)
      .is("deleted_at", null)
      .limit(500);
    if (readError) {
      setError(humanError(readError));
      return;
    }
    const map: Values = {};
    const tagMap: Record<string, string> = {};
    for (const row of (data ?? []) as Array<{ section_key: string; field_key: string; value: unknown; tag: string }>) {
      const key = `${row.section_key}.${row.field_key}`;
      map[key] = row.value;
      tagMap[key] = row.tag;
    }
    setValues(map);
    setTags(tagMap);
    const nextRows: Rows = {};
    for (const field of drawn.flatMap((section) => section.fields).filter((entry) => entry.type === "list")) {
      nextRows[field.key] = toRows(map[field.key], field.columns);
    }
    setRows(nextRows);
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function write(key: string, value: unknown) {
    const [section, ...rest] = key.split(".");
    const field = rest.join(".");
    setBusy(key);
    setError(null);
    setNote(null);
    try {
      // Promoting an inference to a fact is a decision, and the write guard wants an approved
      // tag_promotion before it lets the value through. The owner typing the value is that
      // decision, so record it where the guard looks instead of bypassing the guard.
      if (["INFERENCE", "ASSUMPTION"].includes(tags[key] ?? "") && workspaceId) {
        // Read back: this row is the permission the write guard looks for, so a refused insert has to stop
        // the write here instead of letting it through unrecorded.
        const { data: approvalRows, error: approvalError } = await supabase().from("approvals").insert({
          workspace_id: workspaceId,
          project_id: projectId,
          type: "tag_promotion",
          status: "approved",
          payload: { field: `${key}.default` },
          note: "صاحب الحساب كتب القيمة بنفسه",
          decided_by: (await supabase().auth.getUser()).data.user?.id ?? null,
          decided_at: new Date().toISOString(),
        }).select("id");
        if (approvalError) {
          setError(humanError(approvalError));
          return;
        }
        if (!((approvalRows ?? []) as unknown[]).length) {
          setError("قرار الاعتماد ماتسجّلش — مفيش صف رجع من القاعدة، فالقيمة ماتحفظتش.");
          return;
        }
      }
      const { error: writeError } = await supabase().rpc("bb_write", {
        p_project: projectId,
        p_section: section,
        p_field: field,
        p_item: "default",
        p_value: value,
        p_tag: "FACT",
        p_source: "كتبها صاحب الحساب",
        p_confidence: "high",
        p_reason: "إدخال يدوي في شاشة البراند برين",
        p_author: "owner",
      });
      if (writeError) {
        setError(humanError(writeError));
        return;
      }
      setNote(`اتحفظ: ${key}`);
      setDrafts((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
      await load();
    } finally {
      setBusy(null);
    }
  }

  const textField = (key: string, label: string, hint: string, multiline?: boolean) => {
    const current = drafts[key] ?? asInput(values[key]);
    return (
      <div key={key} className={multiline ? "brain-field brain-field-wide" : "brain-field"} style={{ display: "grid", gap: 4 }}>
        <label className="text-xs" style={{ fontWeight: 700 }}>
          {label}
          <span className="text-muted" style={{ fontWeight: 400 }}> — {hint}</span>
        </label>
        {multiline ? (
          <textarea className="field-input" rows={3} value={current} onChange={(event) => setDrafts({ ...drafts, [key]: event.target.value })} />
        ) : (
          <input className="field-input" dir={key === "company.website" ? "ltr" : undefined} value={current} onChange={(event) => setDrafts({ ...drafts, [key]: event.target.value })} />
        )}
      </div>
    );
  };

  const rowsOf = (field: ListField) => rows[field.key] ?? [Object.fromEntries(field.columns.map((column) => [column.key, ""]))];

  /** The rows as the brain stores them: every filled cell kept, empty rows dropped. */
  const itemsOf = (field: ListField) =>
    rowsOf(field)
      .map((row) => {
        const item: Record<string, string> = {};
        for (const [column, cell] of Object.entries(row)) {
          if (String(cell).trim()) item[column] = String(cell).trim();
        }
        return item;
      })
      .filter((item) => Object.keys(item).length > 0);

  const listDirty = (field: ListField) => JSON.stringify(itemsOf(field)) !== JSON.stringify(toItems(values[field.key]));

  const listField = (field: ListField) => {
    const current = rowsOf(field);
    const setCell = (index: number, column: string, cell: string) => {
      const next = current.map((row, i) => (i === index ? { ...row, [column]: cell } : row));
      setRows({ ...rows, [field.key]: next });
    };
    return (
      <div key={field.key} className="brain-field brain-field-wide" style={{ display: "grid", gap: 6 }}>
        <strong className="text-xs">{field.label}</strong>
        {/* Nothing saved yet: the table below is one blank row, which on its own looks like a table
            that failed to load. The line says the table is empty and what fills it. */}
        {(rows[field.key] ?? []).length === 0 ? (
          <span className="text-xs text-muted" style={{ lineHeight: 1.8 }}>
            لسه مفيش صفوف محفوظة هنا — اكتب أول صف في الجدول تحت واحفظ.
          </span>
        ) : null}
        {/* One header for the table. A header repeated over every row is six tables pretending to
            be one, and the merchant reads the labels instead of the values. */}
        <div className="brain-row brain-row-head text-xs text-muted">
          {field.columns.map((column) => (
            <span key={column.key}>{column.label}</span>
          ))}
        </div>
        {current.map((row, index) => (
          <div key={index} className="brain-row">
            {field.columns.map((column) => (
              // On a phone the header row is hidden and each cell carries its own column name:
              // four labels stacked above four stacked inputs is a form nobody can read.
              <label key={column.key} style={{ display: "grid", gap: 2, minWidth: 0 }}>
                <span className="brain-cell-label text-xs text-muted">{column.label}</span>
                <input
                  className="field-input"
                  aria-label={`${field.label} — ${column.label}`}
                  value={row[column.key] ?? ""}
                  onChange={(event) => setCell(index, column.key, event.target.value)}
                />
              </label>
            ))}
          </div>
        ))}
        <div>
          <button
            className="btn btn-quiet"
            style={{ fontSize: 12 }}
            onClick={() => setRows({ ...rows, [field.key]: [...current, Object.fromEntries(field.columns.map((column) => [column.key, ""]))] })}
          >
            + صف كمان
          </button>
        </div>
      </div>
    );
  };

  /** Everything changed in one section, written in one press. */
  const saveSection = async (section: Catalogue[number]) => {
    setBusy(`section:${section.key}`);
    try {
      for (const field of section.fields) {
        if (field.type === "list") {
          if (listDirty(field as unknown as ListField)) await write(field.key, itemsOf(field as unknown as ListField));
        } else {
          const draft = drafts[field.key];
          if (draft !== undefined && draft !== asInput(values[field.key])) await write(field.key, draft.trim());
        }
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="mb-6 border border-line p-4" style={{ maxWidth: "100%", minWidth: 0, overflowX: "hidden" }}>
      <style>{`
        .brain-grid{display:grid;gap:12px;grid-template-columns:1fr;min-width:0}
        @media(min-width:900px){.brain-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
        .brain-grid > *{min-width:0;max-width:100%}
        .brain-field{min-width:0;max-width:100%}
        .brain-field-wide{grid-column:1/-1}
        .brain-field input,.brain-field textarea,.brain-field .field-input{max-width:100%;box-sizing:border-box}
        .brain-row{display:grid;gap:6px;grid-template-columns:1fr;min-width:0}
        .brain-row-head span{padding:0 2px}
        .brain-cell-label{display:none}
        @media(max-width:619px){.brain-row-head{display:none}.brain-cell-label{display:block}}
        @media(min-width:620px){.brain-row{grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr))}}
      `}</style>
      <h2 className="mb-1 text-sm font-semibold">الحقول الأساسية</h2>
      <p className="mb-3 text-xs text-muted">
        العشرة دول اللي بيوقفوا بناء اللاندنج لو ناقصين. الباقي في «متقدم» — مش مطلوب عشان تبدأ.
      </p>
      {error && <p className="mb-2 text-xs" style={{ color: "var(--destructive)" }}>{error}</p>}
      {note && <p className="mb-2 text-xs" style={{ color: "var(--success, #0a7a3d)" }}>{note}</p>}
      <div className="brain-grid">
        {CORE.slice(0, 2).map((entry) => textField(entry.key, entry.label, entry.hint, entry.multiline))}
        {listField(PRODUCTS_FIELD)}
        {CORE.slice(2).map((entry) => textField(entry.key, entry.label, entry.hint, entry.multiline))}
      </div>
      <div className="mt-3">
        <button
          className="btn btn-primary"
          style={{ fontSize: 12 }}
          disabled={busy !== null}
          onClick={() => void saveSection({
            key: "core",
            label: "الحقول الأساسية",
            fields: [...CORE.map((entry) => ({ key: entry.key, label: entry.label, type: entry.multiline ? "longtext" : "text", question: entry.hint, columns: [] })), PRODUCTS_FIELD as unknown as CatalogueField],
          })}
        >
          {busy === "section:core" ? "بيحفظ…" : "احفظ الحقول الأساسية"}
        </button>
      </div>

      {catalogue.map((section) => (
        <div key={section.key} className="mt-5" data-section={section.key}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h3 className="text-sm font-semibold">{section.label}</h3>
            <button
              className="btn btn-primary"
              style={{ fontSize: 12 }}
              disabled={busy !== null}
              onClick={() => void saveSection(section)}
            >
              {busy === `section:${section.key}` ? "بيحفظ…" : "احفظ القسم"}
            </button>
          </div>
          <div className="brain-grid">
            {section.fields.map((field) =>
              field.type === "list"
                ? listField({ key: field.key, label: field.label, columns: field.columns })
                : textField(
                    field.key,
                    field.label,
                    // An empty field shows the question it is waiting for. A field that hides until it
                    // is filled is a field nobody knows is missing.
                    asInput(values[field.key]).trim() ? "" : field.question,
                    field.type !== "text",
                  ),
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
