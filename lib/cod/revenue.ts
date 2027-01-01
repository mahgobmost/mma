// Revenue, in the two senses this product uses — defined once each.
//
// "الإيراد" on its own is ambiguous: an order that was placed is a value, and an order that was
// delivered is money. Two screens quoting "الإيراد" over different sets is how a merchant compares
// the board to the report and believes a change that never happened. So each sense has one function,
// one label that says what it counts, and one note that says what it does not.
//
// The same rule answers the other money question — «where is this order's money?» — and it is the
// only answer in the product. It used to be answered in four places with four lists: this file, the
// sales report, the reconciliation screen and the dashboard each had their own set of statuses, and
// each list was missing a different spelling. A row written «ملغى» was a cancellation to none of
// them, so it was counted as a sale on every screen at once. One list, one normalizer, and every
// screen reads this file.

import { normalizeOrderState, normalizePaymentState } from "../orders/parity";
import { roundMoney } from "../money/round";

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

// --- where the money is ---------------------------------------------------------------------------

/** The one state whose money is in the drawer: the parcel arrived and was paid for. */
const COLLECTED = new Set(["delivered"]);

/** States the parcel is still moving in: no money yet, and none lost yet. */
const ON_THE_ROAD = new Set(["new", "confirmed", "preparing", "awaiting_shipment", "shipped", "return_requested", "returning"]);

/** States whose money is not revenue: cancelled, came back, or refused at the door. */
const LOST = new Set(["cancelled", "shipment_returned", "returned"]);

export type MoneyWhere = "collected" | "on_the_road" | "lost" | "unknown";

/**
 * The one answer to «where is this order's money?».
 *
 * Every spelling the rows already carry goes through `normalizeOrderState` first, because the rows
 * are not consistent: `canceled`, «ملغي» and «ملغى» are the same state as `cancelled`, and
 * `refused` and «مرفوض» are the same state as `returned`. A screen that keeps its own list has to
 * remember all of them; this one does not, so a spelling it has never seen is normalized once and
 * every screen agrees.
 */
export function moneyWhereOf(status: string | null | undefined): MoneyWhere {
  const key = normalizeOrderState(String(status ?? "")).trim().toLowerCase();
  if (COLLECTED.has(key)) return "collected";
  if (ON_THE_ROAD.has(key)) return "on_the_road";
  if (LOST.has(key)) return "lost";
  return "unknown";
}

export function isCollectedStatus(status: string | null | undefined): boolean {
  return moneyWhereOf(status) === "collected";
}

export function isLostStatus(status: string | null | undefined): boolean {
  return moneyWhereOf(status) === "lost";
}

/**
 * أوردر «راح» على العميل: حالته ملغية/مرتجعة، **أو** فلوسه اتردت له.
 *
 * التعريف كان الحالة بس، فالعميل اللي أوردراته الاتنين «مردود للعميل» واترد له ٧٩٨ كان كارت بيقول
 * «اتلغت أو ارتجعت ٠». الرد مالوش حالة في القايمة (`refunded` مش من LOST)، فالتعريف لازم يشوف المرتجع
 * كمان — ومكانه هنا مرة واحدة عشان الكارت والجدول مايختلفوش.
 */
export function countsAsLost(order: { status: string | null | undefined; id?: string | null }, refundedOrderIds?: Set<string>): boolean {
  if (isLostStatus(order.status)) return true;
  if (order.id && refundedOrderIds?.has(order.id)) return true;
  return moneyWhereOf(order.status) === "lost";
}

// --- the two revenues ------------------------------------------------------------------------------

export type RevenueOrder = {
  status: string;
  total: number | null;
  /** `landing_orders.payment_status` — الفلوس اتحصّلت ولا لأ. */
  payment_status?: string | null;
  /** The cash written down when it was handed over, when someone wrote it down. */
  collected?: number | null;
};

/**
 * هل فلوس الأوردر ده بقت في إيد التاجر؟
 *
 * **قاعدة واحدة:** `payment_status = 'paid'`. حالة الشحنة (`delivered`) مابتحددهاش: صف على الحي كان
 * `delivered` و`unpaid`، والداشبورد كان بيقوله «متحصّل 414» وهو لسه في الشارع. وكل شغلنا دفع عند
 * الاستلام — يعني كل أوردر متسلّم كان بيتحسب فلوس في الإيد وهو مع المندوب.
 */
export function isPaid(order: { payment_status?: string | null }): boolean {
  return normalizePaymentState(String(order.payment_status ?? "")).trim().toLowerCase() === "paid";
}

/**
 * الفلوس دخلت خلاص؟ «مدفوع» و«مستني رد مبلغ» الاتنين دخلوا.
 *
 * عيب مقيس على الحي: أوردر ٣٩٠ اتحصّل، وبعد ما اترد بقى `refund_pending` — فخرج من «المحصّل» وطلع
 * «—» و«الصافي: مش معروف». الفلوس مااختفتش: دخلت ورجعت. المحصّل بيفضل ٣٩٠ والمردود ٣٩٠ والصافي صفر،
 * والحالة معروفة رياضيًا — «مش معروف» مش إجابة على سؤال عندنا عليه رقم.
 */
export function isCollected(order: { payment_status?: string | null }): boolean {
  const state = normalizePaymentState(String(order.payment_status ?? "")).trim().toLowerCase();
  // `refunded` كمان: الفلوس اتحصّلت فعلًا وبعدين اتردّت — والمردود بيتخصم في `netOfRefunds`. اتقاس على
  // الحي: أوردر ٣٩٠ محصّل واترد، وطلع من عمود التحصيل فبقي «٢٦٠ محصّل · صافي −١٣٠» بدل ٦٥٠/٣٩٠/٢٦٠.
  return state === "paid" || state === "refund_pending" || state === "refunded";
}

/**
 * الفلوس اللي **مع المندوب**: الأوردر اتسلّم واتحصّل من العميل، ولسه ماتسوّاش مع التاجر.
 *
 * رقم لوحده، مش «متحصّل» ومش صفر. التاجر لازم يعرف فين فلوسه: في إيده، ولا في شنطة المندوب.
 */
export function withCourierRevenue(orders: RevenueOrder[]): RevenueSum & { orders: number } {
  const rows = orders.filter((order) => isCollectedStatus(order.status) && !isCollected(order));
  return { ...sumTotals(rows), orders: rows.length };
}

/**
 * المبلغ المحصّل فعلًا لكل أوردر: المحصّل واللي مستني رد مبلغ.
 *
 * المبلغ المسجّل وقت التحصيل لو موجود، وإلا الإجمالي. `refund_pending` بيدخل هنا لأن فلوسه دخلت فعلًا
 * ورجعت — والمردود بيتخصم في `netOfRefunds`، فلو خرج من هنا يبقى المردود بيتخصم من رقم مافيهوش الأصل.
 */
export function paidAmountOf(order: RevenueOrder): number | null {
  if (!isCollected(order)) return null;
  if (typeof order.collected === "number" && Number.isFinite(order.collected)) return order.collected;
  return typeof order.total === "number" && Number.isFinite(order.total) ? order.total : null;
}

/**
 * الفلوس اللي **دخلت** فعلًا — حتى لو اتردت بعد كده.
 *
 * العطل المقيس: أوردر اتحصّل ٣٩٠ واترد ٣٩٠، فحالته بقت `refunded`. `paidAmountOf` بيرجّع `null` لأن
 * الدفع مش `paid`، فالتقرير طبع «الفلوس اللي دخلت: —» و«الصافي: مفيش» بدل **٣٩٠ و٠**. الفلوس دخلت
 * ورجعت — ده صفر، مش مجهول.
 *
 * عشان كده السؤال هنا مختلف عن «الفلوس فين دلوقتي» (`splitMoney`): ده سؤال «دخل كام»، والرد
 * `cod_collected` المسجّل مهما كانت حالة الدفع بعده (paid · refunded · refund_pending). والمبلغ
 * المجهول يفضل `null` — صفر مش بديل.
 */
export function moneyInAmountOf(order: RevenueOrder): number | null {
  if (typeof order.collected === "number" && Number.isFinite(order.collected)) return order.collected;
  // مدفوع (أو اترد/مستني رد) من غير مبلغ مكتوب: الإجمالي هو أفضل دليل على اللي دخل.
  if (paymentShowsMoney(order)) {
    return typeof order.total === "number" && Number.isFinite(order.total) ? order.total : null;
  }
  // حالة دفع تانية من غير مبلغ مسجّل = مفيش دليل إن فلوس دخلت.
  return null;
}

/** Payment states that can only be reached after money came in. `unpaid`/`payment_failed` are not. */
const PAYMENT_SHOWS_MONEY = new Set(["paid", "refund_pending", "refunded"]);

function paymentShowsMoney(order: RevenueOrder): boolean {
  return PAYMENT_SHOWS_MONEY.has(normalizePaymentState(String(order.payment_status ?? "")).trim().toLowerCase());
}

/** مجموع اللي دخل فعلًا عبر الأوردرات، واللي من غير مبلغ بيتعدّ لوحده. */
export function moneyInRevenue(orders: RevenueOrder[]): RevenueSum & { orders: number; unmeasured: number } {
  let value = 0;
  let counted = 0;
  let unmeasured = 0;
  for (const order of orders) {
    const amount = moneyInAmountOf(order);
    if (amount === null) {
      // دخل من غير مبلغ مسجّل: بيتعدّ كـ«مش مقاس»، مايتحسبش صفر.
      if (typeof order.collected === "number" || paymentShowsMoney(order)) unmeasured += 1;
      continue;
    }
    value += amount;
    counted += 1;
  }
  // القيمة `null` لما مفيش صف واحد فيه مبلغ — مجموع مفيش مش صفر. والصفوف اللي دخلت من غير مبلغ
  // بتتعدّ في `unmeasured` عشان الشاشة تقول «ناقص بعددهم» بدل ما تطبع رقمًا كاملًا وهو مش كامل.
  return { value: counted === 0 ? null : roundMoney(value), count: counted, orders: counted, unmeasured };
}

/** إجمالي المحصّل فعلًا عبر الأوردرات — مدفوع بس، مفيش حالة شحنة بتدخل فيه. */
export function paidRevenue(orders: RevenueOrder[]): RevenueSum & { orders: number } {
  // `isCollected` مش `isPaid`: أوردر اترد عليه لسه دخل فلوسه، والمردود بيتخصم في `netOfRefunds`.
  const rows = orders.filter((order) => isCollected(order));
  return { ...sumTotals(rows, paidAmountOf), orders: rows.length };
}

export type RevenueSum = {
  /** Null when no order carries a usable value — a sum of nothing is not zero. */
  value: number | null;
  /** How many orders the sum rests on. */
  count: number;
};

/**
 * The cash one order actually brought in.
 *
 * The recorded collection wins over the order's own total: a courier who handed over less than the
 * invoice (a shortfall, a discount agreed at the door) wrote the real number down, and a report that
 * keeps quoting the invoice is quoting a hope.
 *
 * The invoice stands in for the cash only on an order that was delivered. A cancelled parcel and one
 * that never left the desk brought nothing in, and reading their total as «collected» is how a refund
 * bigger than the cash that came in looked payable: an order of 500 cancelled before shipping had a
 * 500 refund room and nobody had paid a pound of it.
 */
export function collectedAmountOf(order: RevenueOrder): number | null {
  // **القاعدة واحدة:** الفلوس اللي دخلت هي اللي اتكتبت إنها دخلت (`payment_status='paid'` + `cod_collected`)،
  // مش اللي الشحنة بتاعتها وصلت. النسخة القديمة كانت بترجّع إجمالي أي أوردر `delivered` كأنه متحصّل —
  // فصفحة العميل قالت «محصّل فعليًا 1,177» ومجموع `cod_collected` لنفس العميل صفر، والداشبورد في نفس
  // اللحظة قال «مفيش أوردر متحصل». شاشتين، رقمين، نفس الحقيقة.
  return paidAmountOf(order);
}

function sumTotals(
  orders: RevenueOrder[],
  pick: (order: RevenueOrder) => number | null = (order) => order.total,
): RevenueSum {
  const totals = orders
    .map(pick)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  // الجمع الخام بيطلع كسر: ١٠ أوردرات بين ١٠٠ و١٠٠٠ جنيه طلعت ٦٧٣٢.٣٤٩٩٩٩٩٩٩٩٩٩ في الجافاسكريبت،
  // وقاعدة البيانات بتقول ٦٧٣٢.٣٥. `refundedSum` بيقرّب من الأول، فالنصين مكانوش على نفس القاعدة.
  return {
    value: totals.length ? roundMoney(totals.reduce((a, b) => a + b, 0)) : null,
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
  // نفس تعريف `paidRevenue` بالحرف — الدالة دي فضلت باسمها لأن تقرير المبيعات و`engine` بينادوها،
  // والاسمين بيرجّعوا نفس الرقم. لو اتفرّقوا تاني، يبقى فيه مصدرين لرقم فلوس واحد.
  return paidRevenue(orders);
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
    // The average is money like any other sum: 812.375 of two orders is 406.19, not 406. Rounding it to
    // the pound here is the same loss the rest of this file was fixed for, one division later.
    value: sum.value !== null && sum.count > 0 ? roundMoney(sum.value / sum.count) : null,
    priced: sum.count,
    orders: live.length,
  };
}

// --- the boxes -------------------------------------------------------------------------------------

export type MoneyBucket = { count: number; amount: number; shipping: number };

export type MoneyOrder = RevenueOrder & {
  shipping?: number | null;
  payment_status?: string | null;
};

export type MoneySplit = {
  /** In the drawer: delivered, valued at the cash that was recorded for it. */
  collected: MoneyBucket;
  /**
   * Still moving. A state this build does not know lands here too, so no order disappears from the
   * boxes; it is named in `unknownStates` so the screen can say it saw something it does not know.
   */
  onTheRoad: MoneyBucket;
  /** Gone with the parcel: cancelled, returned, refused. */
  lost: MoneyBucket;
  /** The spellings that were not a state at all — printed, never silently filed. */
  unknownStates: string[];
  /**
   * Money marked as paid on an order that was never delivered. It is not collected (a payment flag
   * is not a parcel in the customer's hands), and it is not nothing either: it is counted here so a
   * merchant can see the cash the delivery status does not explain.
   */
  paidNotDelivered: { count: number; amount: number };
  /**
   * Delivered orders whose collected amount was never recorded.
   *
   * `null` is not zero: adding it as zero put a delivered order in the drawer at 0 while the merchant was
   * owed its total, and the box still said «collected». Counted here instead, so the screen can say the
   * drawer is short by this many orders rather than print a number it does not have.
   */
  collectedUnmeasured: number;
};

function emptyBucket(): MoneyBucket {
  return { count: 0, amount: 0, shipping: 0 };
}

/**
 * Every order into exactly one box, with the money that box holds.
 *
 * The reconciliation screen, the sales report and the dashboard all ask this question, and they used
 * to answer it with three different lists — which is how a cancelled order was a loss on one screen
 * and a sale on another. The sum of the three boxes is the value of every order given to this
 * function, so the check that says «الأوردرات = الصناديق» has something true to compare.
 */
export function splitMoney(orders: MoneyOrder[]): MoneySplit {
  const split: MoneySplit = {
    collected: emptyBucket(),
    onTheRoad: emptyBucket(),
    lost: emptyBucket(),
    unknownStates: [],
    paidNotDelivered: { count: 0, amount: 0 },
    collectedUnmeasured: 0,
  };
  const unknown = new Set<string>();

  for (const order of orders) {
    // **المكان اللي الفلوس فيه بيتحدد بالدفع، مش بحالة الشحنة.** الأوردر المتسلّم اللي لسه ماتحصّلش
    // فلوسه مع المندوب مش في الدرج — والنسخة القديمة كانت بتحطّه في «متحصّل» لمجرد إن الشحنة وصلت.
    const where: "collected" | "lost" | "onTheRoad" = isPaid(order)
      ? "collected"
      : isLostStatus(order.status)
        ? "lost"
        : "onTheRoad";
    const total = typeof order.total === "number" && Number.isFinite(order.total) ? order.total : 0;
    const bucket = where === "collected" ? split.collected : where === "lost" ? split.lost : split.onTheRoad;
    bucket.count += 1;
    if (where === "collected") {
      // The same rule the shipping line below already follows: a number that was never recorded is not a
      // zero. An order paid with no cash written down is counted as unmeasured, and the drawer says so.
      const collected = collectedAmountOf(order);
      if (collected === null) split.collectedUnmeasured += 1;
      else bucket.amount += collected;
      bucket.shipping += typeof order.shipping === "number" && Number.isFinite(order.shipping) ? order.shipping : 0;
    } else {
      bucket.amount += total;
    }
    if (moneyWhereOf(order.status) === "unknown") unknown.add(String(order.status ?? "").trim() || "—");
    // الفلوس اللي دخلت قبل ما الشحنة تخرج: بقت في صندوق «متحصّل» (لأن الدفع هو اللي بيحدد)، وبتتسمّى
    // هنا كمان لأن التاجر لازم يعرف إن فيه أوردر اتدفع وعمره ماخرجش.
    if (where === "collected" && !isCollectedStatus(order.status)) {
      split.paidNotDelivered.count += 1;
      split.paidNotDelivered.amount += total;
    }
  }

  split.unknownStates = [...unknown];
  return split;
}

// --- refunds ---------------------------------------------------------------------------------------

export type RefundRow = { amount: number | null };

export type RefundSum = {
  /** What was paid back, over the rows that carry an amount. */
  value: number;
  /** How many refunded rows carried an amount. */
  count: number;
  /** Refunded rows with no amount recorded — counted, never read as zero and never dropped. */
  unmeasured: number;
};

/**
 * What came back to customers.
 *
 * A refund row with no amount is the interesting one: the money left, nobody wrote how much, and a
 * total that quietly skips it says the merchant got back more than they did. So it is counted in
 * `unmeasured` and the screen says the deduction is incomplete, instead of printing a total that
 * looks exact.
 */
export function refundedSum(rows: RefundRow[]): RefundSum {
  let value = 0;
  let count = 0;
  let unmeasured = 0;
  for (const row of rows) {
    if (typeof row.amount === "number" && Number.isFinite(row.amount)) {
      value += row.amount;
      count += 1;
    } else {
      unmeasured += 1;
    }
  }
  return { value: roundMoney(value), count, unmeasured };
}

/** Collected money less what was paid back. Null stays null: a sum of nothing is not a net of zero. */
export function netOfRefunds(collected: number | null, refunded: number): number | null {
  if (collected === null || !Number.isFinite(collected)) return null;
  return roundMoney(collected - refunded);
}

export type NetCollected = {
  /** What the delivered orders brought in, before anything went back. */
  collected: number | null;
  /** What was paid back against them. */
  refunded: number;
  /** What stayed. Null when nothing was collected to measure. */
  net: number | null;
  /** Refunded rows with no amount: the deduction is short by this many rows. */
  unmeasured: number;
};

/**
 * The money question every screen asks, answered once.
 *
 * «اتحصّل» on its own is a number that only grows: the refund leaves the shop and no screen subtracts
 * it, so the merchant reads a figure that was never in the drawer. The three parts are returned
 * together — what came in, what went back, what stayed — because a net printed alone is a number
 * nobody can check.
 *
 * `refunds` are the refunded rows of the same period, in the same window as the orders they are
 * subtracted from.
 */
/**
 * المردودات اللي تخص أوردرات الفترة.
 *
 * المردود بيخص **أوردر**، مش تاريخ: صف مرتجع ممكن يكون `refunded_at` بتاعه فاضي (اللي سجّله ما كتبش
 * الوقت) أو متسجل بعدين. الفلترة بـ`refunded_at` بتشيل الصفوف دي، فالشاشة بتقول «مردود 0» والفلوس
 * راجعة فعلًا. القاعدة هنا: خُد كل مردودات المساحة، وسيب اللي أوردره في الفترة.
 */
export function refundsOfOrders<T extends { order_id: string }>(refunds: T[], orderIds: Iterable<string>): T[] {
  const ids = orderIds instanceof Set ? orderIds : new Set(orderIds);
  return refunds.filter((row) => ids.has(row.order_id));
}

export function netCollected(orders: RevenueOrder[], refunds: RefundRow[]): NetCollected {
  // «المحصّل» هنا هو اللي **دخل**، حتى لو اترد بعد كده — عشان الصافي يبقى ٠ لما المردود يساوي المحصّل،
  // مش «مش معروف».
  const collected = moneyInRevenue(orders);
  const refunded = refundedSum(refunds);
  return {
    collected: collected.value,
    refunded: refunded.value,
    net: netOfRefunds(collected.value, refunded.value),
    unmeasured: refunded.unmeasured,
  };
}

/**
 * الاسترداد بيتقسم نصين: اللي غطّته فلوس دخلت فعلًا، واللي اترد على أوردر **ما اتحصّلش**.
 *
 * العطل المقيس: أوردرات مسلّمة محصّلها صفر اترد عليها 1,600 من 1,900، والصافي طلع **−535**. الصافي
 * السالب مش رقم إيراد — هو أثر استرداد على فلوس مادخلتش. فالخصم بيتحسب على المغطّى بس، والباقي
 * بيتقال في خانة منفصلة اسمها صريح.
 */
export type RefundSplit = {
  /** استرداد على أوردر دخل منه فلوس — ده اللي بيتخصم من الصافي. */
  covered: number;
  /** استرداد على أوردر محصّله صفر أو مجهول — بيتقال، مابيتخصمش من الصافي. */
  uncollected: number;
  /** صفوف استرداد من غير مبلغ — العدد، مش الصفر. */
  unmeasured: number;
};

export function splitRefunds(
  refunds: Array<RefundRow & { order_id?: string | null }>,
  collectedByOrder: Map<string, number | null>,
): RefundSplit {
  let covered = 0;
  let uncollected = 0;
  let unmeasured = 0;
  for (const row of refunds) {
    if (typeof row.amount !== "number" || !Number.isFinite(row.amount)) {
      unmeasured += 1;
      continue;
    }
    const orderId = row.order_id ?? "";
    const collected = orderId ? collectedByOrder.get(orderId) ?? null : null;
    // المغطّى: الأوردر دخل منه فلوس. الباقي: مفيش فلوس دخلت، أو الأوردر مش في القايمة (مجهول ⇒ مانخصمش).
    if (typeof collected === "number" && collected > 0) covered += row.amount;
    else uncollected += row.amount;
  }
  return { covered: roundMoney(covered), uncollected: roundMoney(uncollected), unmeasured };
}
