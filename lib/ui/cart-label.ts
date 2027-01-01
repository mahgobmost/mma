// اسم زرار السلة اللي قارئ الشاشة بينطقه — عربي، وبالجمع الصح.
//
// الزرار كان بيقول «Cart» و«1 items in the cart»: إنجليزي في واجهة عربية، وجمع غلط على واحد. اللي
// بيقرا الشاشة بيسمع الاسم ده لوحده، فلو غلط الزرار مش موجود بالنسبة له.
import { toArabicDigits } from "../text/digits";

/** العربي بيعدّ ٠ · ١ · ٢ · ٣–١٠ · ١١+ بشكل مختلف، والاسم لازم يتبع الرقم اللي جنبه. */
export function cartLabel(count: number): string {
  const n = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  if (n === 0) return "السلة فاضية";
  if (n === 1) return "عنصر واحد في السلة";
  if (n === 2) return "عنصرين في السلة";
  if (n <= 10) return `${toArabicDigits(String(n))} عناصر في السلة`;
  return `${toArabicDigits(String(n))} عنصر في السلة`;
}
