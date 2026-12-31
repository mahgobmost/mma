// What a deleted option takes with it.
//
// The option a customer picked is written into the order, the order's line, the stock ledger and the
// purchase orders. Deleting the option is not a tidy-up: `landing_orders.variant_id` and
// `landing_order_items.variant_id` are `on delete set null`, so the order keeps its product and loses
// which colour was sold; `stock_movements.variant_id` is `on delete cascade`, so the whole stock history
// of that option goes with it. The screen used to delete on one click with none of that said.
export type Usage = { table: "order_items" | "orders" | "movements" | "purchases"; count: number };

const LABEL: Record<Usage["table"], string> = {
  orders: "أوردر",
  order_items: "سطر أوردر",
  movements: "حركة مخزون",
  purchases: "سطر أمر شراء",
};

/** Whether this delete needs an explicit yes, and the sentence that asks for it. */
export function variantUsage(usages: Usage[]): { used: boolean; lines: string[]; sentence: string } {
  const counted = usages.filter((usage) => usage.count > 0);
  const lines = counted.map((usage) => `${usage.count.toLocaleString("en-US")} ${LABEL[usage.table]}`);
  if (!counted.length) return { used: false, lines: [], sentence: "" };
  const movements = counted.find((usage) => usage.table === "movements");
  const orders = counted.filter((usage) => usage.table === "orders" || usage.table === "order_items");
  const parts = [`الخيار ده مستعمل في ${lines.join(" · ")}.`];
  if (orders.length) parts.push("لو مسحتيه، الأوردرات هتفضل موجودة بس مش هيبان فيها أي خيار اتباع.");
  if (movements) parts.push("وسجل المخزون بتاع الخيار ده هيتشال معاه — القطع اللي دخلت وخرجت مش هتبان تاني.");
  return { used: true, lines, sentence: parts.join(" ") };
}

/**
 * The sentence after a save that stopped halfway. The deletes run before the edits, so a failure leaves
 * the option list half-written: what was removed is gone, what was typed is not. The message names that
 * — a screen that says «فشل» over a table that lost rows sends the merchant to retype what already
 * happened.
 */
export function partialSaveNote(reason: string, removedCount: number): string {
  const landed = removedCount > 0 ? " — الخيارات اللي شيلتيها اتشالت خلاص، والباقي ماتحفظش" : "";
  return `${reason}${landed}. الشاشة اتحدّثت من الداتابيز.`;
}
