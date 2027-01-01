// الكسر اللي بيتعرض في واجهة عربية: «0 من 1»، مش «1 / 0».
//
// في سياق RTL، «0 / 1» بيتقري من اليمين للشمال فالشاشة بتعرض «1 / 0» — والرقمين لوحدهم مش بيقولوا
// مين البسط ومين المقام، فاللي بيقرا مايعرفش إذا كان خلّص ولا لسه. الكلمة بينهم («من») بتحدد الترتيب
// في الاتجاهين، فمفيش حاجة تتقلب.
import { toArabicDigits } from "../text/digits";

/** «مكتمل» أو أي كلمة قبل الكسر — بتتحط قبل الأرقام عشان الجملة تفضل عربية من الأول. */
export function ratioText(done: number, total: number): string {
  const d = Number.isFinite(done) ? Math.max(0, Math.round(done)) : 0;
  const t = Number.isFinite(total) ? Math.max(0, Math.round(total)) : 0;
  return `${toArabicDigits(String(d))} من ${toArabicDigits(String(t))}`;
}

/** نفس الحاجة لما الكسر يبقى وصف لكارت: «3 من 12 مكتمل». */
export function ratioWithLabel(done: number, total: number, label: string): string {
  const tail = label.trim();
  return tail ? `${ratioText(done, total)} ${tail}` : ratioText(done, total);
}
