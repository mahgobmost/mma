// الخطة المعتمدة بتتحسب على براند برين وقت الاعتماد. لو البراند برين اتغيّر بعدها، التشغيل بيقرا
// نسخة قديمة — والمستخدم بيبقى فاكر إن اللي كتبه دخل.
//
// حصل بالحرف: المستخدم ملّى «الكلمات الممنوعة» و«قواعد الصوت»، واتأكد إنهم محفوظين، وضغط «ابدأ التشغيل»
// تاني — ورجع نفس الرفض بنفس المرحلة، لأن التشغيل بيقرا الخطة المعتمدة. والشاشة كانت بتقول له «املأهم
// والتشغيل بيكمّل»، وده كلام غير صحيح. تلات محاولات على نفس الحاجة وهو بيعمل الصح.
//
// الحل: بصمة للحقول وقت الاعتماد، ومقارنة عند بداية التشغيل. الفرق معناه «اعتمد تاني»، مش «جرّب تاني».
import { createHash } from "node:crypto";

export type BrainRowLike = { field: string; value: unknown };

/** الحقل اللي قيمته فاضية مش محسوب: البراند برين بيعدّه ناقص، فالفاضي مش «تغيير» لوحده. */
export function isEmptyBrainValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  if (typeof value === "object") return Object.keys(value as object).length === 0;
  return false;
}

/**
 * بصمة لكل حقل على حدة، مش بصمة واحدة للكل: كده نقدر نقول **أنهي** حقل اتغيّر، مش بس إن فيه تغيير.
 * والترتيب مش مؤثر، فقراية البراند برين بترتيب مختلف مابتغيّرش النتيجة.
 */
export function brainMap(rows: readonly BrainRowLike[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const row of rows) {
    if (isEmptyBrainValue(row.value)) continue;
    const text = typeof row.value === "string" ? row.value.trim() : JSON.stringify(row.value);
    map[row.field] = createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16);
  }
  return map;
}

/** بصمة واحدة للبراند برين كله — بتتحفظ مع الخطة وبتتقارن عند التشغيل. */
export function brainFingerprint(rows: readonly BrainRowLike[]): string {
  const map = brainMap(rows);
  const lines = Object.keys(map).sort().map((field) => `${field}=${map[field]}`);
  return createHash("sha256").update(lines.join("\n"), "utf8").digest("hex").slice(0, 32);
}

/** الحقول اللي اتغيّرت بين الاعتماد ودلوقتي: اللي اتغيّرت قيمتها، واللي اتشالت، واللي اتضافت. */
export function changedFields(before: Record<string, string> | null | undefined, rows: readonly BrainRowLike[]): string[] {
  const now = brainMap(rows);
  const old = before ?? {};
  const all = new Set([...Object.keys(old), ...Object.keys(now)]);
  return [...all].filter((field) => old[field] !== now[field]).sort();
}

/**
 * هل الخطة المعتمدة بقت قديمة؟
 *
 * **الخطة اللي من غير بصمة مابتتحذّرش.** ده مش تسامح: الاعتماد بيرجّع الصف من غير `plan` لو الـselect
 * ماطلبوش، و`changedFields(undefined, rows)` بيعتبر كل حقل مليان «اتغيّر» — فالمستخدم كان يشوف
 * «البراند برين اتغير (٣ حقول) — اعتمد الخطة تاني» في نفس لحظة ما الشاشة بتقول «الخطة معتمدة»،
 * ويلف في حلقة: يعتمد، يتحذّر، يعتمد. الحقيقة إن مفيش بصمة نقارن بيها، فالسكوت أصدق من ادّعاء تغيير.
 */
export function staleAfterApproval(
  saved: { status?: string | null; plan?: { brain_map?: Record<string, string> | null } | null } | null | undefined,
  rows: readonly BrainRowLike[],
): string[] {
  if (!saved || saved.status !== "approved") return [];
  const stamped = saved.plan?.brain_map;
  if (!stamped || typeof stamped !== "object") return [];
  return changedFields(stamped, rows);
}
