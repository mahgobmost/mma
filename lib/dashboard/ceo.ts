// The CEO view: the numbers a business owner asks for, each with a light and a way back to the cause.
//
// The spec's CEO DASHBOARD lists eleven widgets, three traffic lights (green, yellow, red) and one
// rule: every widget links to its root cause. So a widget here is never a bare number. It carries
// the value, how it was measured, what it is missing, and the screen where the underlying rows live.
//
// A number the data cannot support is `unknown` and says what is missing — never a zero dressed up
// as a measurement, and never an estimate presented as a fact. The one estimate on this screen (cash
// forecast) is labelled as an estimate and names the two numbers it multiplies.

import {
  DELIVERY_RATE_NOTE,
  deliveryRate as sharedDeliveryRate,
  isCodStatus,
  normalizeStatus,
  pastConfirmationCount,
  type CodStatus,
} from "@/lib/cod/lifecycle";
import { AVERAGE_LABELS, REVENUE_LABELS, REVENUE_NOTES, averageOrder, isLostStatus, netCollected, placedRevenue, type RefundRow } from "@/lib/cod/revenue";

export type WidgetState = "green" | "yellow" | "red" | "unknown";
export type WidgetUnit = "currency" | "percent" | "count" | "text";

export type Widget = {
  key: string;
  label: string;
  value: number | null;
  unit: WidgetUnit;
  state: WidgetState;
  /** What the number is made of, in one line. */
  note: string;
  /** Where the rows behind it live, so the widget links to the cause and not to a dead end. */
  href: string;
  /** The thing to fix first when the light is not green. */
  root_cause: string;
  /** True when the value is arithmetic on other numbers rather than a measurement. */
  estimated?: boolean;
};

export type OrderRow = {
  status: string;
  total: number | null;
  created_at: string;
  /** Courier attempts; null on rows written before the column existed. */
  ship_attempts?: number | null;
  /** الحقلان اللي بيقولوا الفلوس دخلت ولا لأ — «متحصّل» بيتحدد بيهم، مش بحالة الشحنة. */
  payment_status?: string | null;
  cod_collected?: number | null;
};
export type VariantRow = { impressions: number; conversions: number };
export type ExperimentRow = { status: string };
export type StageRow = { status: string };

export type CeoInput = {
  orders: OrderRow[];
  variants: VariantRow[];
  experiments: ExperimentRow[];
  stages: StageRow[];
  /** Brand brain values by "section.field". Missing keys are missing knowledge, not zero. */
  brain: Record<string, unknown>;
  /**
   * How many fields the catalogue defines. The health share is measured against the catalogue, not
   * against the rows that happen to exist — a project with three saved fields would otherwise read
   * as 100% healthy, because its three rows are all filled.
   */
  brainCatalogTotal?: number | null;
  /**
   * What was paid back in the same period. Without it the board's money only grows: a fully returned
   * order stays collected, and the profit is measured on cash the customer already had back.
   */
  refunds?: RefundRow[];
  thresholds?: Partial<Thresholds>;
};

export type Thresholds = {
  delivery_rate: { green: number; yellow: number };
  roas: { green: number; yellow: number };
  brand_completeness: { green: number; yellow: number };
  research_done: { green: number; yellow: number };
  margin: { green: number; yellow: number };
};

export const DEFAULT_THRESHOLDS: Thresholds = {
  delivery_rate: { green: 70, yellow: 50 },
  roas: { green: 2.5, yellow: 1.5 },
  brand_completeness: { green: 70, yellow: 40 },
  research_done: { green: 90, yellow: 60 },
  margin: { green: 30, yellow: 15 },
};

/** A light, from a value and the two lines that separate green, yellow and red. */
export function light(value: number | null, lines: { green: number; yellow: number }): WidgetState {
  if (value === null || !Number.isFinite(value)) return "unknown";
  if (value >= lines.green) return "green";
  if (value >= lines.yellow) return "yellow";
  return "red";
}

/** Kept as the module's own export; the set itself lives in revenue.ts so there is one definition. */
export function isLost(status: string): boolean {
  return isLostStatus(status);
}

function money(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return Math.round(value);
}

function num(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value.replace(/[^\d.-]/g, "")) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** A brand brain list value, read as rows. Never invents a row for an empty field. */
function rows(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object");
}

/** The average of a numeric column across rows that have it. Null when no row has it. */
function avg(rowsIn: Record<string, unknown>[], key: string): number | null {
  const values = rowsIn.map((row) => num(row[key])).filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function sum(rowsIn: Record<string, unknown>[], key: string): number | null {
  const values = rowsIn.map((row) => num(row[key])).filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0);
}

/**
 * The eleven widgets, in the spec's order. Every one of them answers, even when the answer is
 * "the data for this is not here yet".
 */
export function buildCeoWidgets(input: CeoInput): Widget[] {
  const t: Thresholds = {
    delivery_rate: { ...DEFAULT_THRESHOLDS.delivery_rate, ...input.thresholds?.delivery_rate },
    roas: { ...DEFAULT_THRESHOLDS.roas, ...input.thresholds?.roas },
    brand_completeness: { ...DEFAULT_THRESHOLDS.brand_completeness, ...input.thresholds?.brand_completeness },
    research_done: { ...DEFAULT_THRESHOLDS.research_done, ...input.thresholds?.research_done },
    margin: { ...DEFAULT_THRESHOLDS.margin, ...input.thresholds?.margin },
  };

  // One definition, from revenue.ts: this widget is what the orders are worth once placed, not money.
  const placed = placedRevenue(input.orders);
  const revenue = placed.value;
  const orderCount = placed.orders;

  // Funnel: how many orders are still new, confirmed past that, and delivered.
  //
  // The states are `lib/cod/lifecycle.ts`'s, not a list of spellings kept here. This board had its own
  // three («delivered · تم التسليم · مسلّم»), so a parcel recorded as «تم التوصيل» was delivered on
  // /cod and invisible here, and the same week had two confirmation rates. A row whose status this
  // build does not know is counted apart instead of being dropped.
  const byStatus = new Map<string, number>();
  for (const order of input.orders) {
    const key = normalizeStatus(order.status) ?? "unknown";
    byStatus.set(key, (byStatus.get(key) ?? 0) + 1);
  }
  const stateCounts: Partial<Record<CodStatus, number>> = {};
  for (const [state, count] of byStatus) {
    if (isCodStatus(state)) stateCounts[state] = count;
  }
  // A delivered order also passed confirmation: the confirmation step counts everything that got
  // past it, from the same list the COD report uses.
  const deliveredCount = stateCounts.delivered ?? 0;
  const confirmedCount = pastConfirmationCount(stateCounts);
  const created = input.orders.length;
  // The delivery rate is the COD report's, not a second one computed here: it is delivered ÷ what left
  // the desk. Counting every order in the denominator made /ceo and /cod disagree on the same week.
  const codCounts = {
    confirmed: 0,
    preparing: 0,
    awaiting_shipment: 0,
    shipped: 0,
    delivered: 0,
    returned: 0,
    shipment_returned: 0,
  };
  for (const order of input.orders) {
    const normalized = normalizeStatus(order.status);
    if (normalized && normalized in codCounts) codCounts[normalized as keyof typeof codCounts] += 1;
  }
  const deliveryRate = sharedDeliveryRate(codCounts);

  const products = rows(input.brain["products.products"]);
  const cost = avg(products, "cost");
  const shipping = avg(products, "shipping");
  const returnCost = avg(products, "return_cost");
  // The unit cost needs all three numbers. A missing shipping or return cost is not a zero: it is a
  // cost the brain does not state, and filling it with zero makes the margin and the profit look
  // better than they are. Named gaps are what the owner can fix; a silent zero is not.
  const costGaps = [
    cost === null ? "تكلفة المنتج" : null,
    shipping === null ? "تكلفة الشحن" : null,
    returnCost === null ? "تكلفة المرتجع" : null,
  ].filter((gap): gap is string => gap !== null);
  // The return share is the COD report's shape: return cost × (returned ÷ delivered), counted from the
  // rows. The old form used 1 − delivery rate, which is a different fraction and made the unit cost on
  // this screen disagree with the cost per delivered order on /cod.
  const returnedCount = codCounts.returned + codCounts.shipment_returned;
  const returnShare = codCounts.delivered > 0 ? returnedCount / codCounts.delivered : 0;
  // A second courier attempt is shipping paid twice. It is read from the rows here exactly as /cod
  // reads it, so "تكلفة الأوردر المتسلّم" is one number on both screens instead of two.
  const attempts = input.orders
    .map((order) => order.ship_attempts)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
  const extraAttempts = attempts.reduce((sum, value) => sum + Math.max(0, Math.floor(value) - 1), 0);
  const repeatPerDelivered = codCounts.delivered > 0 ? (shipping !== null ? shipping * extraAttempts : 0) / codCounts.delivered : 0;
  const unitCost =
    cost !== null && shipping !== null && returnCost !== null
      ? cost + shipping + returnCost * returnShare + repeatPerDelivered
      : null;
  // The average order is a measurement, not a price. Falling back to the brain's price turned
  // "متوسط أوردر" into a number nobody measured, and that number then fed the margin, the profit and
  // the cash forecast. No revenue means no average, and the widgets say why.
  // The average is over the orders that carry a value, and the profit multiplies by that same count:
  // a partial sum divided by every order is the null-as-zero mistake wearing a different coat.
  const average = averageOrder(input.orders);
  const avgOrder = average.value;
  const pricedOrders = average.priced;
  // The margin and the profit are measured on delivered orders, the same basis /cod uses. Pairing the
  // average of the orders that were *placed* with the cost of one that was *delivered* compared two
  // different things and called the difference a margin.
  // What came in, what went back, what stayed — the same three parts every other screen prints. The
  // delivered count stays the delivered count; the money is the net.
  const net = netCollected(input.orders, input.refunds ?? []);
  const collected = { value: net.net, count: deliveredCount };
  const avgDelivered = net.net !== null && deliveredCount > 0 ? net.net / deliveredCount : null;
  const marginPercent =
    avgDelivered !== null && unitCost !== null && avgDelivered > 0
      ? Math.round(((avgDelivered - unitCost) / avgDelivered) * 1000) / 10
      : null;
  const profit = avgDelivered !== null && unitCost !== null && collected.count > 0 ? money((avgDelivered - unitCost) * collected.count) : null;

  const campaigns = rows(input.brain["campaigns.campaigns"]);
  const roas = avg(campaigns, "roas");
  const spend = sum(campaigns, "spend");
  const channels = campaigns
    .map((row) => ({ channel: typeof row.channel === "string" ? row.channel : typeof row.name === "string" ? row.name : "", roas: num(row.roas) }))
    .filter((c) => c.channel && c.roas !== null)
    .sort((a, b) => (b.roas ?? 0) - (a.roas ?? 0));

  const stageDone = input.stages.filter((s) => s.status === "done" || s.status === "flagged").length;
  const researchDone = input.stages.length > 0 ? Math.round((stageDone / input.stages.length) * 1000) / 10 : null;

  const brainFilled = Object.values(input.brain).filter((v) => {
    if (v === null || v === undefined) return false;
    if (typeof v === "string") return v.trim() !== "";
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === "object") return Object.keys(v as object).length > 0;
    return true;
  }).length;
  // The catalogue is the denominator. Without it the number is unknown, not "as full as its own rows".
  const brainTotal = typeof input.brainCatalogTotal === "number" && input.brainCatalogTotal > 0 ? input.brainCatalogTotal : null;
  const brandHealth = brainTotal !== null ? Math.round((brainFilled / brainTotal) * 1000) / 10 : null;

  const running = input.experiments.filter((e) => e.status === "running").length;
  const hooks = rows(input.brain["creative.winning_hooks"]);
  const offers = rows(input.brain["offers.offers"]);

  // The weakest step is the one with the lowest pass rate between two neighbouring steps.
  const steps = [
    { key: "created", label: "أوردرات اتعملت", count: created },
    { key: "confirmed", label: "أوردرات اتأكدت", count: confirmedCount },
    { key: "delivered", label: "أوردرات اتسلّمت", count: deliveredCount },
  ];
  let weakest: { from: string; to: string; rate: number } | null = null;
  for (let i = 1; i < steps.length; i += 1) {
    const from = steps[i - 1];
    const to = steps[i];
    if (!from || !to) continue;
    if (from.count <= 0) continue;
    const rate = Math.round((to.count / from.count) * 1000) / 10;
    if (!weakest || rate < weakest.rate) weakest = { from: from.label, to: to.label, rate };
  }

  // The money still expected is what can still arrive: parcels already out, plus the ones confirmed and
  // waiting to go out. `created - delivered` counted cancelled and returned orders as if they were on
  // their way, which is money that will never come.
  const inTransit = codCounts.shipped;
  const toShip = codCounts.confirmed + codCounts.preparing + codCounts.awaiting_shipment;
  const expectedOrders = inTransit + toShip;
  const cashForecast =
    avgOrder !== null && deliveryRate !== null && expectedOrders > 0 ? money(expectedOrders * avgOrder * (deliveryRate / 100)) : null;

  return [
    {
      key: "revenue",
      label: REVENUE_LABELS.placed,
      value: money(revenue),
      unit: "currency",
      state: revenue === null ? "unknown" : "green",
      note: revenue === null ? "مفيش أوردرات بقيمة مسجّلة لسه" : `${REVENUE_NOTES.placed} · ${orderCount} أوردر`,
      href: "/dashboard",
      root_cause: "الرقم ده من أوردرات اللاندنج قبل التحصيل. الفلوس اللي دخلت فعلًا في /cod اسمها «إيراد اللي دخل» — مش نفس الرقم.",
    },
    {
      // A number that disappears leaves the reader not knowing whether it is missing or zero. The
      // average order is its own tile so the gap is visible where the number would be, with the
      // reason beside it, and it is never the brand brain's price standing in for a measurement.
      key: "avg_order",
      label: AVERAGE_LABELS.placed,
      value: avgOrder === null ? null : Math.round(avgOrder),
      unit: "currency",
      state: avgOrder === null ? "unknown" : "green",
      note:
        avgOrder === null
          ? orderCount === 0
            ? "متوسط الأوردر مش مقاس — مفيش أوردر لسه"
            : "متوسط الأوردر مش مقاس — مفيش أوردر بقيمة مسجّلة"
          : `${pricedOrders} أوردر بقيمة من ${average.orders} أوردر حي — المتوسط على اللي ليه قيمة بس`,
      href: "/orders",
      root_cause: "المتوسط بيتقاس من قيمة الأوردرات نفسها، مش من سعر البراند برين. سجّلي قيمة الأوردر أو استوردي أوردرات بقيمة.",
    },
    {
      key: "profit",
      label: "ربح اللي اتسلّم",
      value: profit,
      unit: "currency",
      state: light(marginPercent, t.margin),
      note:
        profit === null
          ? costGaps.length
            ? `محتاج في البراند برين: ${costGaps.join(" · ")}`
            : collected.count === 0
              ? "محتاج أوردر متسلّم بقيمة مسجّلة عشان الربح يتحسب — الربح على اللي وصل، مش على اللي اتسجّل"
              : "محتاج تكلفة الوحدة من البراند برين عشان الربح يتحسب"
          : `هامش ${marginPercent}% على ${collected.count} أوردر متسلّم بمتوسط ${Math.round(avgDelivered ?? 0)}${net.refunded > 0 ? ` بعد مردود ${Math.round(net.refunded)}` : ""}${net.unmeasured > 0 ? ` · ${net.unmeasured} مرتجع من غير مبلغ` : ""} · ${
              attempts.length === 0
                ? "الشحن المكرر مش مسجّل على أي أوردر — مش محسوب"
                : `الشحن المكرر داخل في الحساب (${extraAttempts} محاولة زيادة)`
            }`,
      href: "/projects",
      root_cause: "الربح بيتحسب من تكلفة المنتج + الشحن + المرتجع. الحقل الناقص في البراند برين هو السبب.",
    },
    {
      key: "campaign_health",
      label: "صحة الحملات",
      value: roas === null ? null : Math.round(roas * 100) / 100,
      unit: "percent",
      state: light(roas, t.roas),
      note: roas === null ? "مفيش صفوف حملات بـROAS في البراند برين" : `متوسط ROAS على ${campaigns.length} حملة${spend !== null ? ` · صرف ${Math.round(spend)}` : ""}`,
      href: "/campaign",
      root_cause: "ROAS واطي غالبًا سببه الكرييتيف أو العرض، مش الميديا — شوف أقوى كريتيف وأقوى عرض تحت.",
    },
    {
      key: "brand_health",
      label: "صحة البراند",
      value: brandHealth,
      unit: "percent",
      state: light(brandHealth, t.brand_completeness),
      note: brainTotal === null ? "عدد حقول الكتالوج مش مقروء — النسبة مش مقاسة" : `${brainFilled} من ${brainTotal} حقل في الكتالوج متعبّي`,
      href: "/projects",
      root_cause: "الحقل الفاضي بيمنع المرحلة اللي بتقراه. افتح البراند برين واملا الحقول الناقصة.",
    },
    {
      key: "research_status",
      label: "حالة البحث",
      value: researchDone,
      unit: "percent",
      state: light(researchDone, t.research_done),
      note: input.stages.length === 0 ? "مفيش تشغيل لسه" : `${stageDone} من ${input.stages.length} مرحلة خلصت أو اتعلّمت للمراجعة`,
      href: "/outputs",
      root_cause: "المرحلة اللي واقفة هي اللي بتمنع اللي بعدها. افتح التشغيل وشوف أول مرحلة مش خالصة.",
    },
    {
      key: "active_experiments",
      label: "تجارب شغالة",
      value: running,
      unit: "count",
      state: running > 0 ? "green" : "red",
      note: running > 0 ? `${running} تجربة شغالة` : "مفيش تجربة شغالة — مفيش قياس بيتحرك",
      href: "/experiments",
      root_cause: "من غير تجربة شغالة مفيش رقم بيتحسن. ابدأ تجربة على الهوك أو العرض.",
    },
    {
      key: "top_creative",
      label: "أقوى كرييتيف",
      value: null,
      unit: "text",
      state: hooks.length > 0 ? "green" : "unknown",
      note: hooks.length > 0 ? String(hooks[0]!.name ?? hooks[0]!.text ?? hooks[0]!.hook ?? "") : "مفيش هوك متسجل في البراند برين",
      href: "/outputs",
      root_cause: "الهوك الرابح بيتكتب من مرحلة الكرييتيف. لو مفيش، المرحلة لسه ما انتجتش.",
    },
    {
      key: "top_offer",
      label: "أقوى عرض",
      value: null,
      unit: "text",
      state: offers.length > 0 ? "green" : "unknown",
      note: offers.length > 0 ? String(offers[0]!.name ?? offers[0]!.title ?? "") : "مفيش عرض متسجل",
      href: "/projects",
      root_cause: "العرض بيتصمم في مرحلة تصميم العرض. لو ناقص، الكوبي واللاند بيقروا عرض مش موجود.",
    },
    {
      key: "top_channel",
      label: "أقوى قناة",
      value: null,
      unit: "text",
      state: channels.length > 0 ? "green" : "unknown",
      note: channels.length > 0 ? `${channels[0]!.channel} · ROAS ${channels[0]!.roas}` : "مفيش قناة بـROAS متسجل",
      href: "/campaign",
      root_cause: "القناة الأقوى بتتحدد من نتايج الحملات، مش من الرأي.",
    },
    {
      key: "weakest_step",
      label: "أضعف خط في الـfunnel",
      value: weakest ? weakest.rate : null,
      unit: "percent",
      state: weakest === null ? "unknown" : light(weakest.rate, { green: 80, yellow: 60 }),
      note: weakest ? `${weakest.from} ← ${weakest.to}: ${weakest.rate}%` : "مفيش حالات أوردر كفاية لحساب الخط",
      href: "/dashboard",
      root_cause: "أضعف خط هو أول حاجة تصلحها: لو التأكيد واطي، المشكلة في الكول سنتر أو الرسالة، مش في الإعلان.",
    },
    {
      key: "cash_forecast",
      label: "توقع الكاش",
      value: cashForecast,
      unit: "currency",
      state: cashForecast === null ? "unknown" : light(deliveryRate, t.delivery_rate),
      note:
        cashForecast === null
          ? expectedOrders === 0
            ? "مفيش أوردر ممكن يوصل: مفيش اتشحن ولا مؤكد مستني الخروج"
            : "محتاج متوسط قيمة الأوردر ونسبة الوصول عشان يتوقع"
          : `${expectedOrders} أوردر ممكن يوصل (${inTransit} خرج ولسه ما وصلش + ${toShip} مؤكد ولسه ما خرجش) × متوسط ${Math.round(avgOrder ?? 0)} × نسبة وصول ${deliveryRate}% (${DELIVERY_RATE_NOTE}). مش داخلين: الجديد (لسه ما اتأكدش) والملغي والمرتجع.`,
      href: "/dashboard",
      root_cause: "التوقع ده حساب على نسبة التسليم الحالية. لو التسليم نفسه واطي، التوقع كله بيهبط.",
      estimated: true,
    },
  ];
}

/** How many lights of each colour: the one line a CEO reads first. */
export function lightSummary(widgets: Widget[]): Record<WidgetState, number> {
  const out: Record<WidgetState, number> = { green: 0, yellow: 0, red: 0, unknown: 0 };
  for (const widget of widgets) out[widget.state] += 1;
  return out;
}
