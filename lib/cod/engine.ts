// The COD numbers: what the orders actually did, and what one delivered parcel actually costs.
//
// Cash-on-delivery is a different business from prepaid, and the difference is arithmetic: the money
// only arrives when the courier hands over the parcel, so the delivery rate multiplies every number
// above it. An ad that looks profitable on placed orders can lose money on delivered ones.
//
// Every figure here is either computed from rows that exist, or null with the missing input named.
// There is no default delivery rate, no assumed return cost and no "industry average": a number this
// module cannot support is a number it refuses to print.

import { COD_STATUSES, deliveryRate, normalizeStatus, pastConfirmationCount, type CodStatus } from "./lifecycle";
import { collectedAmountOf, isCollectedStatus, netCollected, type RefundRow } from "./revenue";
import { roundMoney } from "../money/round";

export type CodOrder = {
  status: string;
  total: number | null;
  governorate: string | null;
  created_at: string;
  /** How many times the courier tried. Null on rows written before the column existed. */
  ship_attempts?: number | null;
  /** The cash written down at collection, when it was written down. */
  collected?: number | null;
  /**
   * The cost of the products this order actually sold, summed from its own lines (see
   * `lib/cod/unit-cost.ts`). Null when the lines do not name a product the catalogue prices, and then
   * the report charges the catalogue average and counts the order as one that used it.
   */
  unit_cost?: number | null;
};

/** The owner's own numbers, from the brand brain's product row. Null means the brain does not say. */
export type CodUnitNumbers = {
  price: number | null;
  cost: number | null;
  shipping: number | null;
  return_cost: number | null;
};

export type Counts = Record<CodStatus, number> & { unknown: number };

export type GovernorateLine = {
  governorate: string;
  placed: number;
  arrived: number;
  delivered: number;
  deliveryRate: number | null;
  note: string;
};

export type CodReport = {
  counts: Counts;
  placed: number;
  rates: { confirmation: number | null; delivery: number | null; returns: number | null };
  money: {
    deliveredRevenue: number | null;
    /** What was paid back in the same period. */
    refunded: number;
    /** What stayed: delivered money less refunds. Null when nothing was collected to measure. */
    netCollected: number | null;
    averageDeliveredOrder: number | null;
    costPerDelivered: number | null;
    marginPerDelivered: number | null;
    breakEvenCpaPerPlacedOrder: number | null;
    repeatShipCost: number | null;
    /**
     * Which product cost each delivered parcel was charged: its own order's product, or the
     * catalogue average when the order's lines did not price. The screen prints both counts, because
     * a margin built on the average is a different number from a margin built on the parcel's own cost.
     */
    costBasis: { ownProduct: number; catalogueAverage: number };
  };
  byGovernorate: GovernorateLine[];
  missing: Array<{ what: string; reason: string }>;
};

const EMPTY_COUNTS: Counts = {
  new: 0,
  confirmed: 0,
  preparing: 0,
  awaiting_shipment: 0,
  shipped: 0,
  delivered: 0,
  cancelled: 0,
  shipment_returned: 0,
  return_requested: 0,
  returning: 0,
  returned: 0,
  unknown: 0,
};

function pct(part: number, whole: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

function money(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return roundMoney(value);
}

function sum(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0);
}

function attemptsOf(order: CodOrder): number | null {
  const raw = order.ship_attempts;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) return null;
  return Math.floor(raw);
}

/**
 * The report, from the rows as they are.
 *
 * `minSample` is the number below which a governorate's rate is printed but marked as not evidence:
 * 2 delivered out of 3 is 67%, and saying so without the sample size is how a courier decision gets
 * made on noise.
 */
export function codReport(
  input: { orders: CodOrder[]; numbers: CodUnitNumbers; minSample?: number; refunds?: RefundRow[] },
  minSample = 10,
): CodReport {
  const counts: Counts = { ...EMPTY_COUNTS };
  const unknownStatuses = new Set<string>();
  const known: Array<CodOrder & { normalized: CodStatus }> = [];
  for (const order of input.orders) {
    const normalized = normalizeStatus(order.status);
    if (!normalized) {
      counts.unknown += 1;
      unknownStatuses.add(order.status);
      continue;
    }
    counts[normalized] += 1;
    known.push({ ...order, normalized });
  }

  const placed = input.orders.length;
  const missing: Array<{ what: string; reason: string }> = [];

  if (placed === 0) missing.push({ what: "نسب التسليم والتأكيد", reason: "مفيش أوردر واحد مسجّل لسه" });
  if (counts.unknown > 0) {
    missing.push({
      what: `${counts.unknown} أوردر بحالة مش معروفة`,
      reason: `الحالات دي مش من حالات الأوردر: ${[...unknownStatuses].join(" · ")} — محسوبين في الإجمالي، مش في أي خط`,
    });
  }

  // Everything that got past the confirmation call — the list is `CONFIRMED_STATES` in lifecycle.ts, so
  // the CEO board and this report cannot answer the same question with two different counts.
  const pastConfirmation = pastConfirmationCount(counts);
  const confirmation = placed > 0 ? pct(pastConfirmation, placed) : null;

  // A parcel that left the desk and ended either way. One that came back from shipping is an arrival
  // that failed, so it belongs in the denominator, not in the in-flight pile.
  const arrivals = counts.shipped + counts.delivered + counts.returned + counts.shipment_returned;
  // One definition, from lifecycle.ts, so the CEO board cannot answer this question differently.
  const delivery = deliveryRate(counts);
  if (placed > 0 && arrivals === 0) {
    missing.push({
      what: "نسبة التسليم",
      reason: "مفيش أوردر اتشحن لسه — نسبة التسليم محتاجة أوردرات خرجت مع المندوب",
    });
  }

  const returnsBase = counts.delivered + counts.returned + counts.shipment_returned;
  const returns = returnsBase > 0 ? pct(counts.returned, returnsBase) : null;

  // «اتسلّم» من `lib/cod/revenue.ts`، والمبلغ هو اللي اتسجّل عند التحصيل لو حد سجّله: نفس التعريف
  // اللي التقارير والمطابقة بيقراوا منه، فمفيش شاشة بتقول رقم والـCEO بيقول رقم تاني.
  // القيمة اللي بنقسم عليها = **قيمة** الأوردر المتسلّم، مش الفلوس المتحصّلة منه. الأوردر المتسلّم اللي
  // لسه ماتحصّلش ليه قيمة في الحساب ده، بس مفيش جنيه دخل منه — واللي بيدخل بيتحسب تحت من `netCollected`.
  const deliveredTotals = known
    .filter((o) => isCollectedStatus(o.status))
    .map((o) => (typeof o.total === "number" && Number.isFinite(o.total) ? o.total : null))
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  // The refund left the shop and nothing subtracted it, so «المحصّل» was a number that only grew.
  const collectedNow = netCollected(
    known.map((order) => ({ status: order.status, total: order.total, collected: order.collected ?? null })),
    input.refunds ?? [],
  );
  // **قيمة** الأوردرات المتسلّمة (مبيعات)، مش الفلوس اللي في الدرج: الرقم ده بيقسم على الأوردرات
  // المتسلّمة عشان يطلع متوسط الأوردر والهامش عليه، وده سؤال عن البيع. الكاش اللي دخل بيتحسب تحته
  // من `netCollected` (مدفوع بس) وبيتعرض في خانه لوحده.
  const deliveredRevenue = deliveredTotals.length ? money(deliveredTotals.reduce((a, b) => a + b, 0)) : null;
  // Divided by the delivered orders that carry a value, not by every delivered order: an order with
  // no total is unknown, and treating it as zero drags the average — and the margin and break-even
  // built on it — below the truth. The gap is named in `missing` below.
  const averageDeliveredOrder = deliveredRevenue !== null && deliveredTotals.length > 0 ? money(deliveredRevenue / deliveredTotals.length) : null;

  if (counts.delivered > 0 && deliveredTotals.length < counts.delivered) {
    missing.push({
      what: `قيمة ${counts.delivered - deliveredTotals.length} أوردر متسلّم`,
      reason: "الأوردرات دي اتسجلت من غير مجموع، فالإيراد المحصّل أقل من الحقيقي",
    });
  }

  const withAttempts = known
    .map((o) => attemptsOf(o))
    .filter((value): value is number => value !== null);
  // Only the orders whose attempts are recorded: an order with no attempt count is not one attempt.
  const extraAttempts = withAttempts.reduce((total, value) => total + Math.max(0, value - 1), 0);
  if (placed > 0 && withAttempts.length === 0) {
    missing.push({
      what: "الشحن المكرر",
      reason: "عدد محاولات الشحن مش مسجّل على أي أوردر — الشحن اللي اتدفع مرتين مش محسوب في التكلفة",
    });
  }

  const numbers = input.numbers;
  let costPerDelivered: number | null = null;
  let costBasis = { ownProduct: 0, catalogueAverage: 0 };
  const costPartsMissing: string[] = [];
  if (numbers.cost === null) costPartsMissing.push("تكلفة المنتج");
  if (numbers.shipping === null) costPartsMissing.push("تكلفة الشحن");
  if (counts.returned > 0 && numbers.return_cost === null) costPartsMissing.push("تكلفة المرتجع");

  if (costPartsMissing.length > 0) {
    missing.push({ what: "تكلفة الأوردر المتسلّم", reason: `البراند برين مش قايل: ${costPartsMissing.join(" · ")}` });
  } else if (counts.delivered === 0) {
    missing.push({ what: "تكلفة الأوردر المتسلّم", reason: "مفيش أوردر متسلّم لسه، فالتكلفة مش بتتقسم على حاجة" });
  } else if (numbers.cost !== null && numbers.shipping !== null) {
    const returnShare = counts.returned > 0 && numbers.return_cost !== null ? numbers.return_cost * counts.returned : 0;
    const repeatShare = numbers.shipping !== null ? numbers.shipping * extraAttempts : 0;
    // The parcel's own product cost where its lines named one, the catalogue average where they did
    // not. Summed per order, not per line, so a parcel counts once however many lines it has.
    const delivered = known.filter((order) => normalizeStatus(order.status) === "delivered");
    const own = delivered.filter((order) => typeof order.unit_cost === "number" && Number.isFinite(order.unit_cost));
    const ownCost = own.reduce((sum, order) => sum + (order.unit_cost as number), 0);
    costBasis = { ownProduct: own.length, catalogueAverage: delivered.length - own.length };
    const productCost = ownCost + costBasis.catalogueAverage * numbers.cost;
    costPerDelivered = money((productCost + numbers.shipping * counts.delivered + returnShare + repeatShare) / counts.delivered);
  }

  const marginPerDelivered =
    averageDeliveredOrder !== null && costPerDelivered !== null ? money(averageDeliveredOrder - costPerDelivered) : null;
  if (marginPerDelivered === null && deliveredRevenue === null && counts.delivered > 0) {
    missing.push({ what: "الهامش لكل أوردر متسلّم", reason: "محتاج قيمة الأوردر المتسلّم وتكلفته — واحد منهم على الأقل ناقص" });
  }

  // The line a media buyer actually needs: what one placed order may cost before the delivery rate
  // eats the margin. It is margin × delivery rate, not margin alone.
  const breakEven =
    marginPerDelivered !== null && delivery !== null ? money(marginPerDelivered * (delivery / 100)) : null;
  if (marginPerDelivered !== null && delivery === null) {
    missing.push({ what: "أعلى تكلفة إعلان للأوردر", reason: "محتاجة نسبة تسليم متقاسة — من غيرها الرقم يبقى هامش مش هامش × تسليم" });
  }

  const repeatShipCost = numbers.shipping !== null && extraAttempts > 0 ? money(numbers.shipping * extraAttempts) : null;

  const byGovernorate = governorateLines(known, minSample);

  return {
    counts,
    placed,
    rates: { confirmation, delivery, returns },
    money: {
      deliveredRevenue,
      refunded: collectedNow.refunded,
      netCollected: money(collectedNow.net),
      averageDeliveredOrder,
      costPerDelivered,
      marginPerDelivered,
      breakEvenCpaPerPlacedOrder: breakEven,
      repeatShipCost,
      costBasis,
    },
    byGovernorate,
    missing,
  };
}

function governorateLines(orders: Array<CodOrder & { normalized: CodStatus }>, minSample: number): GovernorateLine[] {
  const groups = new Map<string, { placed: number; delivered: number; arrived: number }>();
  for (const order of orders) {
    const key = (order.governorate ?? "").trim() || "غير مذكور";
    const current = groups.get(key) ?? { placed: 0, delivered: 0, arrived: 0 };
    current.placed += 1;
    if (order.normalized === "delivered") {
      current.delivered += 1;
      current.arrived += 1;
    }
    if (order.normalized === "returned") current.arrived += 1;
    groups.set(key, current);
  }
  return [...groups.entries()]
    .map(([governorate, group]) => {
      const rate = group.arrived > 0 ? pct(group.delivered, group.arrived) : null;
      const note =
        group.arrived === 0
          ? "مفيش أوردر وصل لسه"
          : group.arrived < minSample
            ? `عيّنة صغيرة (${group.arrived} وصل) — النسبة دي مش دليل`
            : `${group.delivered} من ${group.arrived} وصل`;
      return { governorate, placed: group.placed, arrived: group.arrived, delivered: group.delivered, deliveryRate: rate, note };
    })
    .sort((a, b) => b.placed - a.placed || a.governorate.localeCompare(b.governorate));
}

/** The one line a summary reads: the weakest step, by its own rate, or the reason there is none. */
export function weakestStep(report: CodReport): { step: string; rate: number } | null {
  const steps: Array<{ step: string; rate: number | null }> = [
    { step: "التأكيد", rate: report.rates.confirmation },
    { step: "التسليم", rate: report.rates.delivery },
  ];
  const measured = steps.filter((s): s is { step: string; rate: number } => s.rate !== null);
  if (measured.length === 0) return null;
  return measured.reduce((lowest, step) => (step.rate < lowest.rate ? step : lowest));
}

/** Every status, in the order an order passes through them — for a screen that shows the funnel. */
export const FUNNEL_ORDER: CodStatus[] = ["new", "confirmed", "shipped", "delivered", "returned", "cancelled"];
export const ALL_STATUSES = COD_STATUSES;
