// ورقة الأوردرات المجمعة: ١٠ أوردرات في ورقة A4، بنفس حقول البوليصة.
//
// البوليصة (A6) بتتلزق على شنطة واحدة. اللي بيسلّم ١٠ شنط في يوم عايز **ورقة واحدة** يقرا منها كل
// حاجة قبل ما ينزل — مش ١٠ صفحات. الورقة بتحمل نفس الحقول اللي البوليصة بتحملها (الاسم، التليفون،
// المطلوب، الحالة) لأنها هي اللي المندوب بيقراها على الباب.
export const MAX_PER_SHEET = 10;

/** الأوردرات مقسومة على ورقات، ١٠ في الورقة. الفاضي = صفر ورقات، مش ورقة فاضية. */
export function sheetsOf<T>(orders: T[], perSheet: number = MAX_PER_SHEET): T[][] {
  const size = Math.max(1, Math.trunc(perSheet) || MAX_PER_SHEET);
  const sheets: T[][] = [];
  for (let at = 0; at < orders.length; at += size) sheets.push(orders.slice(at, at + size));
  return sheets;
}

/** «ورقة ٢ من ٣» — الرقم اللي بيتطبع في رِجل الورقة عشان الترتيب مايتلخبطش على المكتب. */
export function sheetLabel(index: number, total: number): string {
  return `ورقة ${index + 1} من ${total}`;
}

/** الأوردر اللي مابيتطبعش: مفيش اسم ولا تليفون = سطر فاضي في ورقة المندوب. */
export function printable(order: { name?: string | null; phone?: string | null }): boolean {
  return Boolean(String(order.name ?? "").trim() || String(order.phone ?? "").trim());
}
