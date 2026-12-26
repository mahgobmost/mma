export type Tag = "FACT" | "INFERENCE" | "ASSUMPTION" | "MISSING";
export type Confidence = "high" | "medium" | "low";

export type FieldRow = {
  section_key: string;
  field_key: string;
  item_key: string;
  value: unknown;
  tag: Tag;
  source: string | null;
  confidence: Confidence | null;
  version?: number;
};

export type FieldDefLike = { key: string; label: string; question: string; waitsForCampaign?: boolean };
export type SectionLike = { key: string; label: string; fields: FieldDefLike[] };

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

/**
 * How much of the brain is answered. Two numbers, because they mean different things: the
 * overall share, and the share of the fields a person can answer today. A field that waits for
 * real campaign results (what won, what a past campaign spent) is never a gap the owner can
 * close, so counting it in the same percentage makes the meter accuse them of missing work they
 * cannot do yet. `fillable` is the honest one to show next to the count.
 */
export function completeness(rows: FieldRow[], sections: SectionLike[]) {
  const byKey = new Map(rows.map((r) => [`${r.section_key}.${r.field_key}.${r.item_key}`, r]));
  const perSection = sections.map((s) => {
    const total = s.fields.length;
    const done = s.fields.filter((f) => isComplete(byKey.get(`${s.key}.${f.key}.default`))).length;
    const fillableTotal = s.fields.filter((f) => !f.waitsForCampaign).length;
    const fillableDone = s.fields.filter((f) => !f.waitsForCampaign && isComplete(byKey.get(`${s.key}.${f.key}.default`))).length;
    return {
      key: s.key,
      label: s.label,
      total,
      done,
      pct: total ? Math.round((done / total) * 100) : 0,
      fillableTotal,
      fillableDone,
      fillablePct: fillableTotal ? Math.round((fillableDone / fillableTotal) * 100) : 0,
    };
  });
  const total = perSection.reduce((a, s) => a + s.total, 0);
  const done = perSection.reduce((a, s) => a + s.done, 0);
  const fillableTotal = perSection.reduce((a, s) => a + s.fillableTotal, 0);
  const fillableDone = perSection.reduce((a, s) => a + s.fillableDone, 0);
  return {
    sections: perSection,
    total,
    done,
    pct: total ? Math.round((done / total) * 100) : 0,
    fillableTotal,
    fillableDone,
    fillablePct: fillableTotal ? Math.round((fillableDone / fillableTotal) * 100) : 0,
    waitsForCampaign: total - fillableTotal,
  };
}

export function missingFields(rows: FieldRow[], sections: SectionLike[]) {
  const byKey = new Map(rows.map((r) => [`${r.section_key}.${r.field_key}.${r.item_key}`, r]));
  return sections.flatMap((s) =>
    s.fields
      .filter((f) => !isComplete(byKey.get(`${s.key}.${f.key}.default`)))
      .map((f) => ({ section: s.label, label: f.label, question: f.question })),
  );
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

export function readableDbError(message: string): string {
  const map: Array<[string, string]> = [
    ["tag_promotion_requires_approval", "ترقية الوسم لـ«حقيقة» محتاجة موافقة معتمدة أولًا. اطلب الموافقة من شاشة الموافقات."],
    ["fact_requires_source", "الحقيقة لازم يكون معاها مصدر مكتوب."],
    ["value_required", "القيمة فاضية. اكتب القيمة أو اختار وسم «ناقص»."],
    ["missing_must_be_empty", "وسم «ناقص» معناه الحقل فاضي. امسح القيمة أو غيّر الوسم."],
    ["not_authorized", "مش من حقك تعدّل في مساحة العمل دي."],
    ["missing_permission:brand_brain.write", "دورك الحالي مش مسموح له يكتب في البراند برين."],
    ["project_not_found", "المشروع مش موجود أو اتحذف."],
    ["no_workspace_for_user", "مفيش مساحة عمل مرتبطة بحسابك."],
  ];
  for (const [needle, text] of map) if (message.includes(needle)) return text;
  return message;
}
