// الاقتراح اللي بيضيع مع الـreload مش اقتراح.
//
// كان `planBrainWrites` بيرجّع الاقتراحات في رد التشغيل وخلاص: أول تحديث للصفحة بيرميها، والمستخدم
// بيدخل البراند برين يلاقي حاجة واحدة ويكتب بإيده الباقي. الصفوف هنا بتتحفظ في `brain_suggestions` (0288)
// عشان تفضل معروضة لحد ما يتقرر فيها.
import { fieldLabel } from "../brand-brain/labels";

const TAG_OK = new Set(["fact", "inference", "assumption", "missing"]);

export type SuggestionInput = { field: string; current: string; proposed: string; why: string; tag?: string | null; confidence?: unknown; source?: string | null };

export type SuggestionRow = {
  field_key: string;
  field_label_ar: string;
  current_value: string | null;
  suggested_value: string;
  tag: string | null;
  confidence: number | null;
  source_note: string | null;
};

/**
 * `brain_suggestions.confidence` نسبة مئوية ٠…١٠٠ — مش درجة المرحلة اللي ٠…١٠. القيمة اللي برّه المدى
 * بتبقى `null` بدل ما تتقص في السكوت، والكسر 0–1 بيتضرب في ١٠٠.
 */
export function confidencePercent(raw: unknown): number | null {
  const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() ? Number(raw.replace("%", "").trim()) : NaN;
  if (!Number.isFinite(value)) return null;
  const percent = value > 0 && value <= 1 ? value * 100 : value;
  if (percent < 0 || percent > 100) return null;
  return Math.round(percent);
}

/** صف واحد لكل اقتراح، واسم الحقل بالعربي من نفس كتالوج البراند برين. */
export function suggestionRow(suggestion: SuggestionInput): SuggestionRow {
  const proposed = String(suggestion.proposed ?? "").trim();
  return {
    field_key: suggestion.field,
    field_label_ar: fieldLabel(suggestion.field),
    current_value: String(suggestion.current ?? "").trim() || null,
    suggested_value: proposed.slice(0, 2000),
    // القيد في `0288` بيقبل حروف صغيرة بس (`fact/inference/assumption/missing`) — الوسم بيتهبط للحالة دي
    // وإلا الإدخال بيترفض والاقتراح بيضيع في السكوت.
    tag: TAG_OK.has(String(suggestion.tag ?? "").toLowerCase()) ? String(suggestion.tag).toLowerCase() : "inference",
    confidence: confidencePercent(suggestion.confidence),
    source_note: (suggestion.source ?? suggestion.why ?? "").toString().trim().slice(0, 500) || null,
  };
}
