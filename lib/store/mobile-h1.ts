// عنوان الصفحة على الموبايل: رقم واحد، من الحقل، وبسقف.
//
// الحقل `responsive.h1Mobile` كان بيتحفظ في اللوحة ومش بيتقرا في الستور — فالتاجر بيكتب ٥٠ والستور
// بيعرض النسبة المحسوبة. والقيمة من غير سقف بتفتح الباب لعنوان ٢٠٠px على شاشة ٣٩٠. الدالة دي هي
// التعريف الوحيد: الحقل لو موجود، والسقف ٩٦، والاحتياطي نسبة محسوبة مقفولة على ٦٤.
export const MOBILE_H1_CEILING = 96;
const FALLBACK_CEILING = 64;

export function mobileH1(value: unknown, h1Size: number): number {
  const asked = typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  if (asked !== null) return Math.min(MOBILE_H1_CEILING, asked);
  const desktop = typeof h1Size === "number" && Number.isFinite(h1Size) ? Math.round(h1Size) : FALLBACK_CEILING;
  return Math.max(1, Math.min(desktop, FALLBACK_CEILING));
}
