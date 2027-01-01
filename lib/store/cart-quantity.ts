// زرار «−» في السلة: عند 1 بيشيل السطر، فوق 1 بينقّص.
//
// العطل المقيس: السلة فيها منتج واحد، الزرار مفعّل، والضغط مابيعملش حاجة — `Math.max(1, qty - 1)`
// بيثبّت الكمية على 1 من غير رسالة. عميل عايز يشيل منتج فضل يدوس على زرار شكله شغال.
export type MinusAction = "remove" | "decrease";

export function minusDoes(quantity: number): MinusAction {
  const qty = Number.isFinite(quantity) ? Math.trunc(quantity) : 1;
  return qty <= 1 ? "remove" : "decrease";
}

/** الجملة اللي بتتقال بعد الشيل — الإجراء من غير كلمة بيفضل مشكوك فيه. */
export function removedLineNote(label: string): string {
  const name = String(label ?? "").trim();
  return name ? `شيلنا «${name}» من السلة.` : "شيلنا المنتج من السلة.";
}
