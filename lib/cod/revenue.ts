// Revenue, in the two senses this product uses — defined once each.
//
// "الإيراد" on its own is ambiguous: an order that was placed is a value, and an order that was
// delivered is money. Two screens quoting "الإيراد" over different sets is how a merchant compares
// the board to the report and believes a change that never happened. So each sense has one function,
// one label that says what it counts, and one note that says what it does not.

/** What each number is called on screen. Two names for two different sums, never one for both. */
export const REVENUE_LABELS = {
  placed: "إيراد اللي اتعمل",
  collected: "إيراد اللي دخل",
} as const;

/** What each number counts, in the words a reader can check against the rows. */
export const REVENUE_NOTES = {
  placed: "مجموع قيمة الأوردرات الحية (جديد · مؤكد · اتشحن · اتسلّم) — قيمة اتعملت، مش فلوس دخلت",
  collected: "مجموع قيمة الأوردرات اللي اتسلّمت بس — الفلوس اللي دخلت فعلًا",
} as const;

/** The statuses whose money is not revenue: cancelled, came back, or refused at the door. */
const LOST = new Set(["canceled", "cancelled", "ملغي", "مرتجع", "returned", "refused", "مرفوض", "shipment_returned"]);

export function isLostStatus(status: string): boolean {
  return LOST.has(String(status ?? "").trim().toLowerCase());
}

export type RevenueOrder = { status: string; total: number | null };

export type RevenueSum = {
  /** Null when no order carries a usable value — a sum of nothing is not zero. */
  value: number | null;
  /** How many orders the sum rests on. */
  count: number;
};

function sumTotals(orders: RevenueOrder[]): RevenueSum {
  const totals = orders
    .map((order) => order.total)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  return {
    value: totals.length ? totals.reduce((a, b) => a + b, 0) : null,
    count: totals.length,
  };
}

/** What the orders are worth once placed. Not money: nothing has been collected yet. */
export function placedRevenue(orders: RevenueOrder[]): RevenueSum & { orders: number } {
  const live = orders.filter((order) => !isLostStatus(order.status));
  return { ...sumTotals(live), orders: live.length };
}

/** What was actually collected: the orders that were delivered, and nothing else. */
export function collectedRevenue(orders: RevenueOrder[]): RevenueSum & { orders: number } {
  const delivered = orders.filter((order) => String(order.status ?? "").trim().toLowerCase() === "delivered");
  return { ...sumTotals(delivered), orders: delivered.length };
}

/** What the averages are called on screen: the set they divide over is in the name. */
export const AVERAGE_LABELS = {
  placed: "متوسط الأوردر المسجّل",
  delivered: "متوسط الأوردر المتسلّم",
} as const;

/**
 * The average value of a placed order — over the orders that carry a value, not over all of them.
 * Dividing a partial sum by the full count is the null-reads-as-zero mistake in a different coat: an
 * order with no total would pull the average down as if it had been worth nothing.
 */
export function averageOrder(orders: RevenueOrder[]): { value: number | null; priced: number; orders: number } {
  const live = orders.filter((order) => !isLostStatus(order.status));
  const sum = sumTotals(live);
  return {
    value: sum.value !== null && sum.count > 0 ? Math.round(sum.value / sum.count) : null,
    priced: sum.count,
    orders: live.length,
  };
}
