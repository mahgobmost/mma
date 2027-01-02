// النسختين الصغيرتين بتتجيبوا في قراية **منفصلة** عن القايمة.
//
// **العيب (مراجعة Muse ٢):** القوايم الأربعة بقت تطلب `image_800_url,image_390_url` في نفس استعلام
// المنتجات. لو العمودين اتأخروا (سكيمة لسه ماطلعتش) الاستعلام كله بيفشل، فالقايمة بتقع — عيب صغير في
// الصور بيقفل المتجر. والـfallback القديم كان بيسيب القراية تشتغل **بس بصمت**: بينزّل الأصل الكبير في
// كل كارت ومحدش بيعرف.
//
// **الحل:** القايمة بتقرا الأساسي بس (دلوقتي)، وبعدها استعلام تاني صغير للنسختين على نفس المعرّفات.
// لو التاني فشل، القايمة بتفضل شغالة بالأصل — **والناقص بيتعدّ ومش بيتخفي**: العدد بيرجع في الناتج،
// والصفحة بتحطه على العنصر (`data-copies-missing`) عشان القياس الحي يشوفه، والحارس بيفشل لو الصفر
// مابقاش هو الحالة الطبيعية.
import type { SupabaseClient } from "@supabase/supabase-js";

export type CopyColumns = { image_390_url?: string | null; image_800_url?: string | null };

/**
 * دمج النسختين في الصفوف، بالمعرّف. صف مالوش نسخة بيفضل بلا نسخة (الكارت بيرجع للأصل)، والعدد
 * بيرجع معاه — عشان «فيه ناقص» تبقى معلومة مش إحساس.
 */
export function mergeCopies<T extends { id: string }>(
  rows: T[],
  copies: Array<{ id: string } & CopyColumns> | null,
): { rows: Array<T & CopyColumns>; missing: number } {
  if (!copies) return { rows: rows.map((row) => ({ ...row })), missing: rows.length };
  const byId = new Map(copies.map((copy) => [copy.id, copy]));
  let missing = 0;
  const merged = rows.map((row) => {
    const copy = byId.get(row.id);
    const image390 = copy?.image_390_url ?? null;
    const image800 = copy?.image_800_url ?? null;
    if (!image390 && !image800) missing += 1;
    return { ...row, image_390_url: image390, image_800_url: image800 };
  });
  return { rows: merged, missing };
}

/**
 * القراية التانية: العمودين على نفس المعرّفات. فشلها مش فشل القايمة.
 *
 * `table` بيفضل `store_products`، و`sb` هو نفس القارئ اللي القايمة بتقرا بيه (سيرفر-سايد).
 */
export async function enrichCopies<T extends { id: string }>(
  sb: SupabaseClient,
  rows: T[],
): Promise<{ rows: Array<T & CopyColumns>; missing: number; failed: boolean }> {
  const ids = rows.map((row) => row.id).filter(Boolean);
  if (!ids.length) return { rows: rows.map((row) => ({ ...row })), missing: 0, failed: false };
  const read = await sb.from("store_products").select("id,image_800_url,image_390_url").in("id", ids);
  if (read.error) {
    // **مش سكوت:** العدد بيتحسب كله ناقص، والصفحة بتعلّمه. اللوج بيقول السبب، والقياس الحي بيشوف الأثر.
    console.error(`store/copies: enrich_failed: ${read.error.message}`);
    return { rows: rows.map((row) => ({ ...row })), missing: rows.length, failed: true };
  }
  const merged = mergeCopies(rows, (read.data ?? []) as Array<{ id: string } & CopyColumns>);
  return { ...merged, failed: false };
}
