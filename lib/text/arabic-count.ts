// العدّ بالعربي مش «رقم + كلمة»: «9 أوردر» غلط، و«9 أوردرات» صح، و«2 أوردرين» مش «2 أوردرات».
// النص ده بيتكتب مرة واحدة وبيتقري لكل تاجر، فالغلط فيه بيبان في كل شاشة.
const SINGLE = "واحد";
const DUAL = "اتنين";
const FEW_MAX = 10;

/**
 * الاسم بعد الرقم بالشكل اللي العربي بيقوله.
 * 0 → «مفيش أوردرات» · 1 → «أوردر واحد» · 2 → «أوردرين» · 3–10 → «٥ أوردرات» · 11+ → «١٥ أوردر».
 */
export function arabicCount(count: number, one: string, two: string, few: string, many: string): string {
  const n = Math.trunc(Math.abs(count));
  if (n === 1) return `${one} ${SINGLE}`;
  if (n === 2) return two;
  if (n >= 3 && n <= FEW_MAX) return `${n} ${few}`;
  return `${n} ${many}`;
}

/** أوردر · أوردرين · أوردرات · أوردر. */
export function ordersCount(count: number): string {
  return arabicCount(count, "أوردر", "أوردرين", "أوردرات", "أوردر");
}
