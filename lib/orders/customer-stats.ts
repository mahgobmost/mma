// One customer's numbers, from the same functions the rest of the app uses.
//
// The card used to keep its own copy of the arithmetic and it forgot the refunds: «محصّل فعليًا (الصافي)
// 798» over a table whose two rows both said «مردود للعميل 399», on a customer whose real net was zero.
// The dashboard read the same orders and said zero. Two accounts of one fact, one of them wrong.
//
// So the arithmetic lives here, takes both halves (what came in, what went back), and is a plain function
// of its two arguments: a screen cannot forget the refunds because there is nowhere else to get the
// number from.
import { collectedAmountOf, countsAsLost, isCollectedStatus, moneyInRevenue, netOfRefunds, refundedSum, type RefundRow, type RevenueOrder } from "@/lib/cod/revenue";

export type CustomerStats = {
  delivered: number;
  lost: number;
  open: number;
  /**
   * What came in, before anything went back — or `null` when at least one delivered order never recorded
   * what it collected. A sum with a hole in it is not a number: the card prints «—» instead of a zero that
   * says the customer paid nothing.
   */
  collectedGross: number | null;
  /** What stayed: the number the card prints as «الصافي», or `null` for the same reason. */
  collected: number | null;
  /** True when the money is unknown rather than zero — the screen needs to say which. */
  collectedUnknown: boolean;
  /** What was paid back. */
  refunded: number;
  settled: number;
  rate: number | null;
};

/** `numeric` columns come back as text on some reads; a string amount is money, not a missing value. */
function amountOf(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function customerStats(
  orders: Array<RevenueOrder & { collected?: number | string | null; id?: string | null }>,
  refunds: Array<{ order_id?: string | null; amount: number | string | null }>,
): CustomerStats {
  let delivered = 0;
  let lost = 0;
  let open = 0;
  // الفلوس اللي اتردت بتحوّل الأوردر لـ«راح»: أوردر «مردود للعميل» واترد له ٣٩٩ كان بيتحسب «مفتوح»،
  // فالكارت يقول «اتلغت أو ارتجعت ٠» على عميل رجع له ٧٩٨.
  const refundedOrderIds = new Set(refunds.map((row) => String(row.order_id ?? "")).filter(Boolean));
  for (const order of orders) {
    // The one definition of «اتسلّم» و«راح», from `lib/cod/revenue.ts`.
    if (isCollectedStatus(order.status)) delivered += 1;
    else if (countsAsLost({ status: order.status, id: order.id ?? null }, refundedOrderIds)) lost += 1;
    else open += 1;
  }
  // «المحصّل» هنا = اللي **اتكتب** إنه دخل، بنفس تعريف كارت الأوردر والتقارير (`moneyInRevenue`).
  // السقوط على الإجمالي كان بيخلي كارت العميل يقول 1,177 على أوردرات محصّلها صفر.
  const rows: RevenueOrder[] = orders.map((order) => ({
    status: order.status,
    total: order.total,
    payment_status: order.payment_status ?? null,
    collected: amountOf(order.collected),
  }));
  const collected = moneyInRevenue(rows);
  const refunded = refundedSum(refunds.map((row): RefundRow => ({ amount: amountOf(row.amount) })));
  const money = {
    collected: collected.value,
    refunded: refunded.value,
    net: netOfRefunds(collected.value, refunded.value),
    unmeasured: refunded.unmeasured,
  };
  const settled = delivered + lost;
  return {
    delivered,
    lost,
    open,
    // الرقم الغائب بيفضل غائب: `?? 0` كان بيقول «محصّل ٠» عن عميل دفع ومحدش كتبله المحصّل.
    collectedGross: money.collected,
    collected: money.net,
    collectedUnknown: money.collected === null,
    refunded: money.refunded,
    settled,
    rate: settled ? Math.round((delivered / settled) * 100) : null,
  };
}

/** Kept for the screens that count one order on its own (the row's own money line). */
export { collectedAmountOf };
