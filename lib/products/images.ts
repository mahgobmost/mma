// صور المنتج: رابط + وصف + قرار «زخرفية».
//
// الشكل اللي بيتكتب في `store_products.images` بقى `{url, alt, decorative}` لكل صورة. الصور القديمة
// مكتوبة كنصوص (`["https://…"]`)، والقارئ بيقبل الشكلين: النص بيتقري `{url, alt: "", decorative: false}`
// — يعني **«من غير وصف» مش «وصف مخترع»**. اختراع وصف من اسم المنتج بيعدّي تقرير «صور من غير وصف» وهو غلط.
//
// `decorative` قرار صريح من التاجر إن الصورة زخرفية (بتترسم `alt=""` عن قصد). السكوت مش قرار: صورة
// اتسابت من غير وصف بتتحسب `missing` وتظهر في التقرير، عشان تتنظف مش تتغطى.

export type ProductImage = { url: string; alt: string; decorative: boolean };

/** أقصى طول لوصف الصورة — الشاشة بتقيس عليه، والحفظ بيقص عليه. */
export const ALT_MAX = 160;

function cleanAlt(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > ALT_MAX ? text.slice(0, ALT_MAX) : text;
}

function cleanUrl(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * أي شكل وصل من القاعدة (نص قديم · كائن جديد · خليط) → قايمة موحّدة.
 * الصورة اللي مالهاش رابط بتسقط: صف فاضي في المعرض مش صورة.
 */
export function normalizeImages(value: unknown): ProductImage[] {
  if (!Array.isArray(value)) return [];
  const out: ProductImage[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      const url = cleanUrl(item);
      if (url) out.push({ url, alt: "", decorative: false });
      continue;
    }
    if (item && typeof item === "object") {
      const row = item as { url?: unknown; alt?: unknown; decorative?: unknown };
      const url = cleanUrl(row.url);
      if (!url) continue;
      out.push({ url, alt: cleanAlt(row.alt), decorative: row.decorative === true });
    }
  }
  return out;
}

/** الصور اللي هتتحفظ: نفس الشكل الموحّد، وأقصى عدد بتحدده الشاشة. */
export function imagesForSave(value: unknown, max: number): ProductImage[] {
  return normalizeImages(value).slice(0, Math.max(0, max));
}

/** وصف صورة واحدة — الزخرفية `alt=""` عن قصد، والمشروحة بتقول اللي التاجر كتبه. */
export function altText(image: ProductImage): string {
  return image.decorative ? "" : image.alt;
}

/** صورة من غير وصف ومن غير قرار «زخرفية» = ناقصة، وبتتحسب في التقرير. */
export function isMissingAlt(image: ProductImage): boolean {
  return !image.decorative && image.alt.trim() === "";
}

/** تقرير الصور: كام صورة، كام ناقصة، كام زخرفية — نفس اللي وكيل الواجهة بيقراه. */
export function altReport(images: ProductImage[]): { total: number; missing: number; decorative: number } {
  let missing = 0;
  let decorative = 0;
  for (const image of images) {
    if (image.decorative) decorative += 1;
    else if (isMissingAlt(image)) missing += 1;
  }
  return { total: images.length, missing, decorative };
}
