// لون الخيار: الهيكس اللي التاجر بيكتبه لكل لون في المنتج.
//
// صفحة المنتج كانت بترسم كل خيار كحبة نصية («أسود · M») حتى لما الخيار لونه. المرجع بيرسم دائرة اللون
// نفسها. القاعدة هنا: **اللون اللي التاجر كتبه بس** — مفيش استنتاج لون من اسم الخيار («أسود» مش
// `#000`)، لأن اللون الغلط في صفحة منتج أسوأ من مفيش لون: العميل بيشتري حاجة بلون مش اللي شافها.
//
// الهيكس ٣ أو ٦ خانات، وبيترجع ٦ بحروف صغيرة عشان المقارنة في القاعدة تبقى شكل واحد. أي حاجة تانية
// (`red`، `#12`، `#12345g`) بترجع `null` — يعني «مفيش لون مكتوب»، مش لون مخترع.

export function parseVariantColor(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  if (!value) return null;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(value);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  return /^#[0-9a-f]{6}$/.test(value) ? value : null;
}

/** اللون ده مقروء ولا لأ — للحقول اللي بتتحفظ، عشان التاجر يعرف الخانة الغلط بالاسم. */
export function isVariantColor(raw: unknown): boolean {
  return parseVariantColor(raw) !== null;
}
