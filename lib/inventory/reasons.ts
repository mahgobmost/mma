// What a stock movement was, in the merchant's words.
//
// `stock_movements.reason` holds a code: the eight the function accepts (`sale · oversold · return ·
// restock · cancelled · returned · adjustment · correction`) plus the older names written before the
// function existed (`order · cancel · adjust`). Two screens kept their own translation table, both
// covered six of the nine, and the rest reached the merchant as `sale` and `cancelled` in the middle of
// an Arabic row. One table, and a fallback that never prints the code.

export const MOVEMENT_REASON: Record<string, string> = {
  sale: "بيع",
  order: "بيع",
  oversold: "بيع زيادة عن المتاح",
  return: "مرتجع",
  returned: "مرتجع",
  restock: "توريد",
  cancelled: "إلغاء أوردر",
  cancel: "إلغاء أوردر",
  adjustment: "جرد/تعديل",
  adjust: "جرد/تعديل",
  correction: "تصحيح جرد",
};

/** The movement's name. A code nobody wrote a word for is a movement, not a mystery string. */
export function movementReason(reason: string | null | undefined): string {
  const key = String(reason ?? "").trim().toLowerCase();
  return MOVEMENT_REASON[key] ?? "حركة مخزون";
}
