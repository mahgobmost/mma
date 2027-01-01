// حشو الأقسام اللي التاجر بيحفظه في لوحة التخصيص، ومكان واحد بيحوّله لحشو فعلي على الصفحة.
//
// العطل اللي الملف ده بيقفله (اتقاس على `qa-journey-1231`): عشر مجموعات «الأقسام — X» في اللوحة، كل
// واحدة فيها «حشو فوق» و«حشو تحت». حفظ ١٤ حقل على **112** قال «التخصيص اتحفظ» والحقول قرأت 112، وبعد
// ريلود القسم بيرسم **64/64** زي ما هو — لأن `sectionPad()` في الكود بتكتب `clamp(56px,8vw,96px)`
// ومحدش بيقرا الحقل. الحقل اللي بيتحفظ ومش بيعمل حاجة أسوأ من الحقل الغايب: التاجر بيدفع وقت ويظن إنه
// ظبط حاجة، والفرق بيبان في المتجر من غير ما يعرف السبب.
//
// الشكل: الحقل بيتحول لـCSS variable على `:root` (`--st-sec-hero-top`)، والقسم بيرسم الحشو من الـvar
// نفسه مع نفس القيمة القديمة كاحتياطي (`var(--st-sec-hero-top, clamp(56px,8vw,96px))`). يعني:
//   - الحقل فاضي = المتجر زي ما هو بالظبط، صفر تغيير في الشكل.
//   - الحقل مليان 112 = القسم 112 على الديسكتوب و**56 على الموبايل تلقائيًا** (نص القيمة)، من غير ما
//     التاجر يكتب رقمين.
export const SECTION_SPACE_KEYS = [
  "announce",
  "header",
  "hero",
  "products",
  "featured",
  "categories",
  "reviews",
  "trust",
  "faq",
  "footer",
] as const;

export type SectionSpaceKey = (typeof SECTION_SPACE_KEYS)[number];

/** اللي اتكتب فعلًا في اللوحة. اللي مش مكتوب مالوش مفتاح هنا، فالقسم بياخد حشوه القديم. */
export type SectionSpace = Partial<Record<SectionSpaceKey, { top?: number; bottom?: number }>>;

/** نفس حدود الحقل في المخطط (0–160). الرقم اللي برّه الحد بيتقص عند الرسم، مش بيتشال بصمت. */
export const SECTION_SPACE_MIN = 0;
export const SECTION_SPACE_MAX = 160;

/** النصف اللي الموبايل بياخده: 112 ← 56، ٦٤ ← ٣٢، والفردي بيتقرب لأقرب بكسل. */
export function halfPad(value: number): number {
  return Math.max(SECTION_SPACE_MIN, Math.round(value / 2));
}

function padNumber(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (n < SECTION_SPACE_MIN) return SECTION_SPACE_MIN;
  if (n > SECTION_SPACE_MAX) return SECTION_SPACE_MAX;
  return Math.round(n);
}

/**
 * المفاتيح اللي اللوحة بتكتبها (`section.hero.paddingTop`) مقروءة هنا. فاضي = مفيش حشو مكتوب.
 */
export function readSectionSpace(overrides?: Record<string, unknown> | null): SectionSpace {
  const out: SectionSpace = {};
  if (!overrides) return out;
  for (const key of SECTION_SPACE_KEYS) {
    const top = padNumber(overrides[`section.${key}.paddingTop`]);
    const bottom = padNumber(overrides[`section.${key}.paddingBottom`]);
    if (top === null && bottom === null) continue;
    out[key] = { ...(top === null ? {} : { top }), ...(bottom === null ? {} : { bottom }) };
  }
  return out;
}

/**
 * الـCSS اللي بيحوّل الحشو المكتوب لمتغيّرات. الموبايل في ميديا كويري بعد الديسكتوب، فالقيمة بتتغيّر
 * عند 640px من غير أي جافاسكريبت ومن غير إعادة رسم.
 */
export function sectionSpaceCss(space?: SectionSpace | null): string {
  const entries = Object.entries(space ?? {}) as Array<[SectionSpaceKey, { top?: number; bottom?: number }]>;
  const desktop: string[] = [];
  const mobile: string[] = [];
  for (const [key, pad] of entries) {
    if (typeof pad?.top === "number") {
      desktop.push(`--st-sec-${key}-top:${pad.top}px`);
      mobile.push(`--st-sec-${key}-top:${halfPad(pad.top)}px`);
    }
    if (typeof pad?.bottom === "number") {
      desktop.push(`--st-sec-${key}-bottom:${pad.bottom}px`);
      mobile.push(`--st-sec-${key}-bottom:${halfPad(pad.bottom)}px`);
    }
  }
  if (!desktop.length) return "";
  return `:root{${desktop.join(";")}}@media (max-width:640px){:root{${mobile.join(";")}}}`;
}

/**
 * حشو قسم واحد: الـvar لو التاجر كتبه، والقيمة القديمة لو ماكتبش. بيتحط في `style` بتاع القسم بدل
 * `padding: sectionPad()` — الـinline style بيقرا الـvar وقت الرسم، فالموبايل بياخد النص لوحده.
 */
export function sectionSpaceStyle(
  key: SectionSpaceKey,
  fallbackTop: string,
  fallbackBottom: string = fallbackTop,
): { paddingTop: string; paddingBottom: string } {
  return {
    paddingTop: `var(--st-sec-${key}-top, ${fallbackTop})`,
    paddingBottom: `var(--st-sec-${key}-bottom, ${fallbackBottom})`,
  };
}
