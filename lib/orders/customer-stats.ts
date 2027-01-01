// One customer's numbers, from the same functions the rest of the app uses.
//
// The card used to keep its own copy of the arithmetic and it forgot the refunds: «محصّل فعليًا (الصافي)
// 798» over a table whose two rows both said «مردود للعميل 399», on a customer whose real net was zero.
// The dashboard read the same orders and said zero. Two accounts of one fact, one of them wrong.
//
// So the arithmetic lives here, takes both halves (what came in, what went back), and is a plain function
// of its two arguments: a screen cannot forget the refunds because there is nowhere else to get the
// number from.
import { collectedAmountOf, countsAsLost, isCollectedStatus, netCollected, type RefundRow, type RevenueOrder } from "@/lib/cod/revenue";

export type CustomerStats = {
  delivered: number;
  lost: number;
  open: number;
  /** What came in, before anything went back. */
  collectedGross: number;
  /** What stayed: the number the card prints as «الصافي». */
  collected: number;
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
  const money = netCollected(
    // `payment_status` لازم يعدّي: من غيره `isPaid` بترجّع false والحساب كله يطلع صفر — أو، في النسخة
    // القديمة، يطلع من حالة الشحنة. العميل اللي عنده أوردر متسلّم مش متحصّل مالدته 1,177 كانت من هنا.
    orders.map((order) => ({
      status: order.status,
      total: order.total,
      payment_status: order.payment_status ?? null,
      collected: amountOf(order.collected),
    })),
    refunds.map((row): RefundRow => ({ amount: amountOf(row.amount) })),
  );
  const settled = delivered + lost;
  return {
    delivered,
    lost,
    open,
    collectedGross: money.collected ?? 0,
    collected: money.net ?? 0,
    refunded: money.refunded,
    settled,
    rate: settled ? Math.round((delivered / settled) * 100) : null,
  };
}

/** Kept for the screens that count one order on its own (the row's own money line). */
export { collectedAmountOf };
