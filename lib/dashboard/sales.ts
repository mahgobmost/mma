// What the dashboard's sales card is allowed to call money.
//
// The card said «إجمالي المبيعات» and added up every order's total — cancelled, returned and unpaid
// included — then divided that sum by the orders that had a total at all to print «متوسط الأوردر».
// Every other screen in the app treats a cancelled order as an order and never as money
// (`lib/cod/revenue.ts`), so the dashboard was the one place where cancelling an order raised the
// average. It also hid the sum: nothing on the card said how much of «المبيعات» was money nobody
// would ever collect.
//
// The average here divides the live money by the live orders that carry a value. An order with no
// total is not a zero — it is left out of the denominator and counted, and the orders the rule
// excluded are named with their value so the difference is visible instead of silent.

import { averageOrder, isLostStatus, placedRevenue } from "../cod/revenue";
import { roundMoney } from "../money/round";

export type SalesOrder = {
  status: string;
  total: number | null;
  landing_id?: string | null;
};

/** إيراد الصفحة، أو `null` لما مفيش أوردر متسعّر عليها — «مفيش» مش «صفر». */
export type LandingSales = { count: number; revenue: number | null };

export type SalesTotals = {
  /** What the period's live orders were worth, or `null` when the period priced nothing. */
  revenue: number | null;
  /** Orders that are not lost and carry a value: the denominator of the average. */
  priced: number;
  /** revenue ÷ priced, or null when nothing priced exists — never zero by default. */
  average: number | null;
  /** The orders the rule kept out of `revenue`, and what they carried. Named, not dropped quietly. */
  lostOrders: number;
  lostValue: number;
  /** Every order in the period, live or lost: the count a person expects on «أوردرات الفترة». */
  count: number;
  byLanding: Map<string, LandingSales>;
  noLanding: LandingSales;
};

function round(value: number): number {
  return roundMoney(value);
}

export function salesTotals(orders: SalesOrder[]): SalesTotals {
  let lostOrders = 0;
  let lostValue = 0;
  const byLanding = new Map<string, LandingSales>();
  // الإيراد بيبدأ `null` وبيزيد أول ما ييجي أوردر متسعّر: صفحة جابت أوردرات بلا سعر مالهاش «0 ج.م»،
  // مالهاش رقم.
  const noLanding: LandingSales = { count: 0, revenue: null };

  for (const order of orders) {
    const total = typeof order.total === "number" && Number.isFinite(order.total) ? order.total : null;
    const lost = isLostStatus(order.status);
    // The landing table counts the orders it brought, cancelled or not: that is how much traffic it
    // produced. Its money follows the same rule as the card above it.
    const bucket = order.landing_id ? byLanding.get(order.landing_id) ?? { count: 0, revenue: null } : noLanding;
    bucket.count += 1;
    if (lost) {
      lostOrders += 1;
      if (total !== null) lostValue += total;
    } else if (total !== null) {
      // صفر-مقصود: بداية المجموع صفر: أول أوردر في الدلو بيبدأ من صفر ويزيد عليه رقم معروف — مش رقم مجهول بيتحوّل لصفر.
      bucket.revenue = round((bucket.revenue ?? 0) + total);
    }
    if (order.landing_id) byLanding.set(order.landing_id, bucket);
  }

  // The headline two — «المبيعات» and «متوسط الأوردر» — are `lib/cod/revenue.ts`'s answers, not this
  // file's arithmetic: the dashboard, the sales report and the shop card must not be three sums.
  const placed = placedRevenue(orders.map((order) => ({ status: order.status, total: order.total })));
  const average = averageOrder(orders.map((order) => ({ status: order.status, total: order.total })));
  return {
    revenue: placed.value,
    priced: average.priced,
    average: average.value,
    lostOrders,
    lostValue: round(lostValue),
    count: orders.length,
    byLanding,
    noLanding: { count: noLanding.count, revenue: noLanding.revenue === null ? null : round(noLanding.revenue) },
  };
}
