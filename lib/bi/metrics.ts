// The definitions behind the numbers a decision rests on.
//
// Every dashboard number answers "what is it now". This answers a different question: what is it
// made of, which rows feed it, and which way is good. That matters because two people can quote the
// same word and mean two different sums — "الإيراد" over placed orders or over delivered ones is a
// different business, and "التكلفة" without the returns is a smaller one than the truth.
//
// A metric whose inputs are not in the data is not dropped and not defaulted: it is listed with the
// reason it cannot be measured. A catalogue that hides its gaps teaches people to trust the rest.

import { normalizeStatus } from "../cod/lifecycle";

import { DELIVERY_RATE_NOTE } from "../cod/lifecycle";
import { REVENUE_LABELS } from "../cod/revenue";
import { roundMoney } from "../money/round";

export type MetricArea = "acquisition" | "funnel" | "economics" | "retention";
export type MetricUnit = "money" | "percent" | "count" | "ratio";
export type Direction = "higher" | "lower";

export type MetricDefinition = {
  key: string;
  label: string;
  area: MetricArea;
  /** The arithmetic, in words. A reader who disagrees with the number argues with this line. */
  formula: string;
  /** The columns it reads. Anything not here is not part of it. */
  inputs: string[];
  unit: MetricUnit;
  direction: Direction;
};

export const AREA_LABELS: Record<MetricArea, string> = {
  acquisition: "جذب",
  funnel: "الخط",
  economics: "اقتصاديات",
  retention: "تكرار",
};

export const METRIC_DEFINITIONS: MetricDefinition[] = [
  {
    key: "spend",
    label: "الصرف على الحملات",
    area: "acquisition",
    formula: "مجموع عمود الصرف في صفوف الحملات بالبراند برين — إجمالي، من غير تاريخ",
    inputs: ["campaigns.campaigns.spend"],
    unit: "money",
    direction: "lower",
  },
  {
    key: "cost_per_placed_order",
    label: "تكلفة الأوردر المسجّل",
    area: "acquisition",
    formula: "الصرف ÷ عدد الأوردرات المسجّلة — بشرط إن الصرف يبقى على نفس فترة الأوردرات",
    inputs: ["campaigns.campaigns.spend", "landing_orders"],
    unit: "money",
    direction: "lower",
  },
  {
    key: "cac_per_delivered",
    label: "تكلفة العميل اللي وصل",
    area: "acquisition",
    formula: "الصرف ÷ عدد الأوردرات المتسلّمة — بشرط إن الصرف يبقى على نفس فترة الأوردرات",
    inputs: ["campaigns.campaigns.spend", "landing_orders.status"],
    unit: "money",
    direction: "lower",
  },
  {
    key: "mer",
    label: "الإيراد مقابل الصرف",
    area: "acquisition",
    formula: "الإيراد المحصّل ÷ الصرف على نفس الفترة — أقل من 1 معناه إن اللي دخل أقل من اللي اتصرف",
    inputs: ["landing_orders.total", "campaigns.campaigns.spend"],
    unit: "ratio",
    direction: "higher",
  },
  {
    key: "impressions",
    label: "الظهور",
    area: "acquisition",
    formula: "مجموع الظهور من منصة الإعلانات",
    inputs: ["(مفيش)"],
    unit: "count",
    direction: "higher",
  },
  {
    key: "ctr",
    label: "نسبة النقر",
    area: "acquisition",
    formula: "النقرات ÷ الظهور",
    inputs: ["(مفيش)"],
    unit: "percent",
    direction: "higher",
  },
  {
    key: "placed",
    label: "أوردرات مسجّلة",
    area: "funnel",
    formula: "عدد صفوف الأوردرات في الفترة",
    inputs: ["landing_orders"],
    unit: "count",
    direction: "higher",
  },
  {
    key: "confirmation",
    label: "نسبة التأكيد",
    area: "funnel",
    formula: "(مؤكد + اتشحن + اتسلّم + رجع) ÷ كل الأوردرات",
    inputs: ["landing_orders.status"],
    unit: "percent",
    direction: "higher",
  },
  {
    key: "delivery",
    label: "نسبة التسليم",
    area: "funnel",
    formula: "اتسلّم ÷ (اتشحن + اتسلّم + رجع)",
    inputs: ["landing_orders.status"],
    unit: "percent",
    direction: "higher",
  },
  {
    key: "returns",
    label: "نسبة المرتجعات",
    area: "funnel",
    formula: "رجع ÷ (اتسلّم + رجع)",
    inputs: ["landing_orders.status"],
    unit: "percent",
    direction: "lower",
  },
  {
    key: "aov_placed",
    label: "متوسط الأوردر المسجّل",
    area: "economics",
    formula: "مجموع قيم الأوردرات المسجّلة ÷ عددها",
    inputs: ["landing_orders.total"],
    unit: "money",
    direction: "higher",
  },
  {
    key: "aov_delivered",
    label: "متوسط الأوردر المتسلّم",
    area: "economics",
    formula: "الإيراد المحصّل ÷ عدد الأوردرات المتسلّمة",
    inputs: ["landing_orders.total", "landing_orders.status"],
    unit: "money",
    direction: "higher",
  },
  {
    key: "revenue_collected",
    label: REVENUE_LABELS.collected,
    area: "economics",
    formula: "مجموع قيم الأوردرات اللي حالتها اتسلّم",
    inputs: ["landing_orders.total", "landing_orders.status"],
    unit: "money",
    direction: "higher",
  },
  {
    key: "cost_per_delivered",
    label: "تكلفة الأوردر المتسلّم",
    area: "economics",
    formula: "منقول من تقرير الدفع عند الاستلام: (منتج + شحن) × المتسلّم + مرتجع × الراجع + شحن مكرر، ÷ المتسلّم",
    inputs: ["products.products.cost", "products.products.shipping", "products.products.return_cost", "landing_orders"],
    unit: "money",
    direction: "lower",
  },
  {
    key: "margin_per_delivered",
    label: "هامش الأوردر المتسلّم",
    area: "economics",
    formula: "متوسط الأوردر المتسلّم − تكلفته",
    inputs: ["landing_orders.total", "products.products.cost"],
    unit: "money",
    direction: "higher",
  },
  {
    key: "break_even_cpa",
    label: "أعلى تكلفة إعلان للأوردر",
    area: "economics",
    formula: "الهامش لكل أوردر متسلّم × نسبة التسليم — السقف اللي فوقه الإعلان بيخسر",
    inputs: ["landing_orders", "products.products"],
    unit: "money",
    direction: "higher",
  },
  {
    key: "repeat_order_rate",
    label: "نسبة العملاء اللي طلبوا تاني",
    area: "retention",
    formula: "عدد أرقام الموبايل اللي ليها أكتر من أوردر ÷ عدد الأرقام اللي ليها أوردر",
    inputs: ["landing_orders.phone"],
    unit: "percent",
    direction: "higher",
  },
  {
    key: "revenue_per_customer",
    label: "الإيراد لكل عميل",
    area: "retention",
    formula: "الإيراد المحصّل ÷ عدد أرقام الموبايل المختلفة اللي ليها أوردر",
    inputs: ["landing_orders.total", "landing_orders.phone"],
    unit: "money",
    direction: "higher",
  },
  {
    key: "ltv",
    label: "قيمة العميل على عمره",
    area: "retention",
    formula: "محتاجة إيراد كل عميل على مدى تاريخه — مش على نافذة 90 يوم",
    inputs: ["(مفيش)"],
    unit: "money",
    direction: "higher",
  },
];

export type BiInput = {
  orders: Array<{ phone: string | null; status: string; total: number | null; created_at: string }>;
  /** Sum of the campaigns' spend column, or null when the brain has no campaign rows. */
  spend: number | null;
  /**
   * What period that sum covers. The campaign rows in the brand brain have no date column
   * (name, objective, audience, spend, ctr, cpm, cpa, cvr, roas, results, lessons), so the sum is a
   * total with no period — «undated». Every order number on this screen is the last 90 days.
   */
  spendPeriod: "window" | "undated";
  /** The COD report's own numbers, passed in rather than recomputed: one formula, one place. */
  deliveredRevenue: number | null;
  deliveredCount: number;
  placed: number;
  confirmation: number | null;
  delivery: number | null;
  returns: number | null;
  costPerDelivered: number | null;
  /** Which product cost each delivered parcel was charged: its own order's, or the catalogue average. */
  costBasis?: { ownProduct: number; catalogueAverage: number };
  marginPerDelivered: number | null;
  breakEvenCpa: number | null;
};

export type Metric = MetricDefinition & { value: number | null; note: string };

function pct(part: number, whole: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

function money(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  return roundMoney(value);
}

function ratio(part: number | null, whole: number | null): number | null {
  if (part === null || whole === null || !Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return null;
  return Math.round((part / whole) * 100) / 100;
}

const NOT_IN_DATA = "البيانات مش موجودة: مفيش جدول ظهور ونقرات متوصل، فالرقم ده مش مقاس — مش صفر";

// The screen's orders are the last 90 days. Campaign spend is a total with no date, so dividing one
// by the other is not a smaller truth, it is a different sum: a CPA built from this year's spend and
// last quarter's orders reads as a fact and is not one. The three numbers that would do that stay
// unmeasured, and say which side is missing a period.
const SPEND_UNDATED = "الصرف من غير تاريخ — صفوف الحملات في البراند برين مفيهاش تاريخ، فمجموعه مش على نافذة 90 يوم اللي الأوردرات عليها";

/** The catalogue, with a value where the data supports one and the reason where it does not. */
export function buildMetrics(input: BiInput): Metric[] {
  const phones = new Map<string, number>();
  // An order with no phone number cannot be attributed to a customer. It is left out of the customer
  // count — and counted, so the notes below say how many orders the customer numbers came from.
  let withoutPhone = 0;
  for (const order of input.orders) {
    const phone = (order.phone ?? "").replace(/[^\d]/g, "");
    if (!phone) {
      withoutPhone += 1;
      continue;
    }
    phones.set(phone, (phones.get(phone) ?? 0) + 1);
  }
  const customers = phones.size;
  const phoneNote = withoutPhone > 0 ? ` · ${withoutPhone} أوردر من غير رقم اتشال` : "";
  const repeatCustomers = [...phones.values()].filter((count) => count > 1).length;

  const placedTotals = input.orders.map((o) => o.total).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const placedRevenue = placedTotals.length ? placedTotals.reduce((a, b) => a + b, 0) : null;
  // The delivered orders that carry a value: the denominator of the delivered average.
  const deliveredWithTotal = input.orders.filter(
    (order) => normalizeStatus(order.status) === "delivered" && typeof order.total === "number" && Number.isFinite(order.total),
  ).length;

  const undated = input.spendPeriod === "undated";

  const value: Record<string, { value: number | null; note: string }> = {
    spend: {
      value: money(input.spend),
      note:
        input.spend === null
          ? "البراند برين مفيهوش صفوف حملات فيها صرف"
          : undated
            ? "إجمالي كل الصرف المسجّل — من غير تاريخ، فمش على نافذة 90 يوم"
            : "مجموع صرف الحملات على نفس الفترة",
    },
    cost_per_placed_order: {
      value: input.spend !== null && !undated && input.placed > 0 ? money(input.spend / input.placed) : null,
      // No spend at all is the nearer reason than «the spend has no period»: say the one the data
      // owner has to fix first.
      note:
        input.spend === null
          ? "محتاج صرف الحملات"
          : undated
            ? SPEND_UNDATED
            : input.placed === 0
              ? "مفيش أوردرات في الفترة"
              : `${input.placed} أوردر`,
    },
    cac_per_delivered: {
      value: input.spend !== null && !undated && input.deliveredCount > 0 ? money(input.spend / input.deliveredCount) : null,
      note:
        input.spend === null
          ? "محتاج صرف الحملات"
          : undated
            ? SPEND_UNDATED
            : input.deliveredCount === 0
              ? "مفيش أوردر اتسلّم في الفترة"
              : `${input.deliveredCount} أوردر وصل`,
    },
    mer: {
      value: undated ? null : ratio(input.deliveredRevenue, input.spend),
      note:
        input.spend === null
          ? "محتاج صرف الحملات"
          : undated
            ? SPEND_UNDATED
            : input.deliveredRevenue === null
              ? "الإيراد المحصّل مش متقاس (مفيش أوردر متسلّم بقيمة)"
              : "إيراد محصّل ÷ صرف",
    },
    impressions: { value: null, note: NOT_IN_DATA },
    ctr: { value: null, note: NOT_IN_DATA },
    placed: { value: input.placed, note: "أوردرات الفترة" },
    confirmation: { value: input.confirmation, note: input.confirmation === null ? "مفيش أوردرات" : "من تقرير الدفع عند الاستلام" },
    delivery: { value: input.delivery, note: input.delivery === null ? "مفيش أوردر خرج مع مندوب" : DELIVERY_RATE_NOTE },
    returns: { value: input.returns, note: input.returns === null ? "مفيش أوردر وصل" : "من تقرير الدفع عند الاستلام" },
    // Both averages divide by the orders that carry a value. Dividing by every order would let an
    // unrecorded total act as a zero and pull the average down.
    aov_placed: {
      value: placedRevenue !== null && placedTotals.length > 0 ? money(placedRevenue / placedTotals.length) : null,
      note: placedRevenue === null ? "مفيش أوردر بقيمة مسجّلة" : `${placedTotals.length} أوردر بقيمة من ${input.placed} في الفترة`,
    },
    aov_delivered: {
      value: input.deliveredRevenue !== null && deliveredWithTotal > 0 ? money(input.deliveredRevenue / deliveredWithTotal) : null,
      note:
        input.deliveredCount === 0
          ? "مفيش أوردر اتسلّم"
          : `${deliveredWithTotal} أوردر متسلّم بقيمة من ${input.deliveredCount}${deliveredWithTotal < input.deliveredCount ? " — الباقي من غير إجمالي مسجّل" : ""}`,
    },
    revenue_collected: { value: money(input.deliveredRevenue), note: input.deliveredRevenue === null ? "مفيش أوردر متسلّم بقيمة" : "الفلوس اللي دخلت فعلًا" },
    cost_per_delivered: {
      value: money(input.costPerDelivered),
      note:
        input.costPerDelivered === null
          ? "ناقص رقم في البراند برين — السبب في شاشة الدفع عند الاستلام"
          : input.costBasis && input.costBasis.catalogueAverage > 0
            ? `من تقرير الدفع عند الاستلام · ${input.costBasis.ownProduct} أوردر بتكلفة منتجه و${input.costBasis.catalogueAverage} بمتوسط الكتالوج`
            : "من تقرير الدفع عند الاستلام",
    },
    margin_per_delivered: { value: money(input.marginPerDelivered), note: input.marginPerDelivered === null ? "محتاج القيمة والتكلفة" : "قيمة − تكلفة" },
    break_even_cpa: { value: money(input.breakEvenCpa), note: input.breakEvenCpa === null ? "محتاج نسبة تسليم متقاسة" : "هامش × تسليم" },
    repeat_order_rate: {
      value: pct(repeatCustomers, customers),
      note: customers === 0 ? "مفيش أرقام موبايل مسجّلة" : `${repeatCustomers} من ${customers} رقم${phoneNote}`,
    },
    revenue_per_customer: {
      value: input.deliveredRevenue !== null && customers > 0 ? money(input.deliveredRevenue / customers) : null,
      note: customers === 0 ? "مفيش عملاء" : `${customers} رقم مختلف${phoneNote}`,
    },
    ltv: { value: null, note: "مش مقاس: محتاج تاريخ كل عميل على مدى أطول من نافذة الشاشة — الرقم اللي فوق إيراد الفترة، مش قيمة العمر" },
  };

  return METRIC_DEFINITIONS.map((definition) => {
    const found = value[definition.key];
    return { ...definition, value: found ? found.value : null, note: found ? found.note : "مش محسوب" };
  });
}

/** Grouped by area, in the catalogue's own order — for a screen that reads top to bottom. */
export function byArea(metrics: Metric[]): Array<{ area: MetricArea; label: string; metrics: Metric[] }> {
  const areas: MetricArea[] = ["acquisition", "funnel", "economics", "retention"];
  return areas.map((area) => ({ area, label: AREA_LABELS[area], metrics: metrics.filter((m) => m.area === area) }));
}

/** The metrics that could not be measured, named — the list a data owner works from. */
export function unmeasured(metrics: Metric[]): Metric[] {
  return metrics.filter((metric) => metric.value === null);
}
