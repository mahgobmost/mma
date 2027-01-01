// المخرج بيقول «البراند برين المفروض يتحدّث بكذا» — ومحدش بيطبّق.
//
// كل تشغيلة كانت بتنتج معرفة بتتكتب على الأرض: التاجر يدخل البراند برين يلاقي ١ من ٩٦ بعد تشغيلة كاملة،
// ويكتب بإيده الحاجة اللي النظام لقاها. القاعدة هنا:
//
//  • الحقل الفاضي بيتكتب — ده اللي بيخلّي العداد يتحرك.
//  • القيمة اللي المستخدم كتبها بإيده **أقوى** من أي استنتاج: تتسجّل اقتراح، مش تتكتب فوقها.
//  • القيمة اللي اتغيّرت وعندها قيمة تانية: اقتراح كمان — الكتابة فوق قيمة قديمة في السكوت بتضيّع شغل.
//  • نفس القيمة: مفيش حاجة تتعمل.
import { honestTag } from "./tag-honesty";

export type BrainUpdate = { field?: unknown; value?: unknown; tag?: unknown; source?: unknown };

export type BrainRow = { section_key: string; field_key: string; value: unknown; tag?: string | null; author?: string | null };

export type BrainWrite = { section: string; key: string; value: unknown; tag: string; source: string | null };
export type BrainSuggestion = { field: string; current: string; proposed: string; why: string; tag?: string | null; confidence?: number | string | null; source?: string | null };

export type BrainPlan = { writes: BrainWrite[]; suggestions: BrainSuggestion[]; skipped: number };

const TAGS = new Set(["FACT", "INFERENCE", "ASSUMPTION", "MISSING"]);

/** «market.demand» → القسم والمفتاح. المفتاح اللي مش فيه نقطة مالوش قسم، فمايتكتبش. */
export function splitField(field: string): { section: string; key: string } | null {
  const at = field.indexOf(".");
  if (at <= 0 || at === field.length - 1) return null;
  return { section: field.slice(0, at), key: field.slice(at + 1) };
}

const isEmpty = (value: unknown): boolean => {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
};

const same = (a: unknown, b: unknown): boolean => {
  if (isEmpty(a) && isEmpty(b)) return true;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
};

const preview = (value: unknown): string => {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  return clean.length > 120 ? `${clean.slice(0, 117)}…` : clean;
};

/**
 * إيه اللي بيتكتب وإيه اللي بيتعرض كاقتراح.
 *
 * `existing` مفهرسة بـ`section.key`. الصفوف اللي المستخدم كتبها (`author = 'user'`) بتتحسب «قيمة
 * المستخدم» حتى لو نصّها فاضي — القرار بتاعه.
 */
export function planBrainWrites(updates: BrainUpdate[], existing: BrainRow[]): BrainPlan {
  const byField = new Map<string, BrainRow>();
  for (const row of existing) byField.set(`${row.section_key}.${row.field_key}`, row);

  const plan: BrainPlan = { writes: [], suggestions: [], skipped: 0 };
  const seen = new Set<string>();
  for (const update of updates) {
    const field = typeof update.field === "string" ? update.field.trim() : "";
    const parts = field ? splitField(field) : null;
    if (!parts) {
      plan.skipped += 1;
      continue;
    }
    if (seen.has(field)) {
      plan.skipped += 1;
      continue;
    }
    seen.add(field);
    if (isEmpty(update.value)) {
      plan.skipped += 1;
      continue;
    }
    const row = byField.get(field);
    // الوسم بيمر على `honestTag`: ادعاء عن غياب البيانات مايتوسمش `FACT` (شوف `tag-honesty.ts`).
    const tag = honestTag(update.value, update.tag);
    const source = typeof update.source === "string" && update.source.trim() ? update.source.trim() : null;

    if (!row || (isEmpty(row.value) && row.author !== "user")) {
      plan.writes.push({ section: parts.section, key: parts.key, value: update.value, tag, source });
      continue;
    }
    if (same(row.value, update.value)) {
      plan.skipped += 1;
      continue;
    }
    plan.suggestions.push({
      field,
      current: preview(row.value),
      proposed: preview(update.value),
      why: row.author === "user" ? "الحقل ده مكتوب بإيدك — مش بنكتب فوقه" : "الحقل فيه قيمة تانية — القرار قرارك",
    });
  }
  return plan;
}
