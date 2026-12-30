// Arabic counts, said the way a shopkeeper says them: «منتجين», «٥ منتجات», «١١ منتج».
//
// «2 منتج» is the giveaway that a machine wrote the page. Egyptian Arabic has its own dual and its own
// 3–10 plural, and the store's pages are read by customers, so the number has to agree with the noun.
export type ArabicForms = {
  /** one, no number: «منتج واحد» */
  one: string;
  /** exactly two, no number: «منتجين» */
  two: string;
  /** the 3–10 plural, the number is written before it: «منتجات» */
  few: string;
  /** the 11-and-up singular: «منتج» */
  many: string;
};

export function arabicCount(count: number, forms: ArabicForms): string {
  const value = Math.round(Math.abs(count));
  if (value === 1) return forms.one;
  if (value === 2) return forms.two;
  if (value >= 3 && value <= 10) return `${value} ${forms.few}`;
  return `${value} ${forms.many}`;
}

export const PRODUCT_FORMS: ArabicForms = { one: "منتج واحد", two: "منتجين", few: "منتجات", many: "منتج" };
export const PLACE_FORMS: ArabicForms = { one: "محافظة واحدة", two: "محافظتين", few: "محافظات", many: "محافظة" };
