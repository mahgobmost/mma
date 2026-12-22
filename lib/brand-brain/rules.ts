import { BRAND_BRAIN_SECTIONS } from "./catalog";

export type Tag = "FACT" | "INFERENCE" | "ASSUMPTION" | "MISSING";
export type Confidence = "high" | "medium" | "low";
export type FieldRow = { section_key: string; field_key: string; item_key: string; value: unknown; tag: Tag; source: string | null; confidence: Confidence | null };

export const TAG_LABELS: Record<Tag, string> = { FACT: "حقيقة", INFERENCE: "استنتاج", ASSUMPTION: "افتراض", MISSING: "ناقص" };
export const CONFIDENCE_LABELS: Record<Confidence, string> = { high: "عالية", medium: "متوسطة", low: "منخفضة" };

export function isEmptyValue(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v as object).length === 0;
  return false;
}

export function isComplete(row: FieldRow | undefined): boolean {
  if (!row) return false;
  if (row.tag === "MISSING") return false;
  return !isEmptyValue(row.value);
}

export function completeness(rows: FieldRow[]) {
  const byKey = new Map(rows.map((r) => [`${r.section_key}.${r.field_key}.${r.item_key}`, r]));
  const sections = BRAND_BRAIN_SECTIONS.map((s) => {
    const total = s.fields.length;
    const done = s.fields.filter((f) => isComplete(byKey.get(`${s.key}.${f.key}.default`))).length;
    return { key: s.key, label: s.label, total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  });
  const total = sections.reduce((a, s) => a + s.total, 0);
  const done = sections.reduce((a, s) => a + s.done, 0);
  return { sections, total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

export function missingFields(rows: FieldRow[]) {
  const byKey = new Map(rows.map((r) => [`${r.section_key}.${r.field_key}.${r.item_key}`, r]));
  return BRAND_BRAIN_SECTIONS.flatMap((s) =>
    s.fields.filter((f) => !isComplete(byKey.get(`${s.key}.${f.key}.default`)))
      .map((f) => ({ section: s.label, label: f.label, question: f.question })));
}

export function needsPromotionApproval(previous: Tag | undefined, next: Tag): boolean {
  return (previous === "INFERENCE" || previous === "ASSUMPTION") && next === "FACT";
}

export function validateWrite(input: { tag: Tag; source: string | null; value: unknown }): string[] {
  const errors: string[] = [];
  if (input.tag !== "MISSING" && isEmptyValue(input.value)) errors.push("القيمة فاضية لكن الوسم مش MISSING");
  if (input.tag === "FACT" && !input.source?.trim()) errors.push("وسم FACT لازم يكون معاه مصدر");
  if (input.tag === "MISSING" && !isEmptyValue(input.value)) errors.push("وسم MISSING لازم تكون القيمة فاضية");
  return errors;
}
