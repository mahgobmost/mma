// The shop's own numbers, from the shop's own rows.
//
// The metric catalogue next door answers questions about a campaign: spend, cost per order, margin per
// delivered parcel. Most merchants open this screen with no campaign rows at all, and a dashboard that
// answers only campaign questions reads as «مش مقاس» everywhere. These numbers come from landing_orders
// alone: how many orders, how much money, what an average order is worth, who came back, and which
// product carries the shop. A cancelled order is counted as an order and never as money.
//
// «أفضل منتج» is the one number here that needs a second table, and it used to fake it: the product's
// revenue was read out of the order's own sentence (`bundle`), and the whole order total — shipping,
// other products, the lot — was added to whichever product name came first. That number could not be
// reproduced from the database, because it was not a product's revenue; it was «orders whose line
// started with this name». It is now what it says: the product's own lines, quantity × the price it was
// sold at, with no shipping and no order total anywhere in it.

import { averageOrder, isLostStatus, placedRevenue } from "../cod/revenue";
import { roundMoney } from "../money/round";

export type StoreOrder = {
  id: string;
  phone: string | null;
  status: string;
  total: number | null;
  created_at: string;
  /** The order's own sentence. Kept on the row; no money is read out of it any more. */
  bundle?: string | null;
};

/** One line of an order: which product, how many, and the price it was sold at. */
export type StoreLine = {
  order_id: string;
  product_id: string | null;
  name: string | null;
  qty: number;
  unit_price: number | null;
};

/**
 * الإيراد في النافذة، و`null` لما مفيش ولا أوردر فيه إجمالي مسجّل.
 * `?? 0` هنا كان بيطبع «0 ج.م» على أسبوع فيه أوردرات بإجماليات مش مسجّلة — رقم جديد بثقة مكان «مش مقاس».
 */
export type StoreWindow = { orders: number; priced: number; revenue: number | null };

export type ProductRevenue = {
  key: string;
  /** The product's own name — from the catalogue when the row is still there, from the line when it is gone. */
  name: string;
  /**
   * What the line called it when that is something else: a variant or a bundle label («عبوة واحدة»).
   * A label is not a product name, and a card that printed it sent the merchant looking for a product
   * that does not exist in her catalogue.
   */
  variant: string | null;
  orders: number;
  units: number;
  revenue: number;
};

/** How much of the window the product card could see. A partial answer says so instead of looking whole. */
export type ProductCoverage = {
  /** Orders with at least one line row. */
  ordersWithLines: number;
  /** Orders with no line rows at all: nothing can be attributed to a product for them. */
  ordersWithoutLines: number;
  /** Lines whose unit price was never recorded: they carry no revenue and are named, not counted as zero. */
  linesWithoutPrice: number;
  /** True when the read hit its row ceiling, so the product figure is a floor rather than a total. */
  capped: boolean;
};

export type StoreNumbers = {
  placed: number;
  cancelled: number;
  live: number;
  /** `null` = مفيش ولا أوردر حي بإجمالي مسجّل. مش صفر. */
  revenue: number | null;
  /** كام أوردر من الحيّة بإجمالي مسجّل — الإيراد مجموعه من دول بس، والباقي مش داخل فيه. */
  priced: number;
  aov: number | null;
  customers: number;
  repeatCustomers: number;
  last7: StoreWindow;
  last30: StoreWindow;
  /** The product whose own lines brought the most money. Null when no line carries a price. */
  topProduct: ProductRevenue | null;
  products: ProductCoverage;
};

const DAY = 24 * 60 * 60 * 1000;

function within(orders: StoreOrder[], now: Date, days: number): StoreOrder[] {
  const since = now.getTime() - days * DAY;
  return orders.filter((order) => {
    const at = new Date(order.created_at).getTime();
    return Number.isFinite(at) && at >= since;
  });
}

function windowOf(orders: StoreOrder[]): StoreWindow {
  // The money in the window is `lib/cod/revenue.ts`'s answer, not a sum written here: the shop card,
  // the dashboard and the sales report all print «الإيراد», and three sums are three answers.
  return {
    orders: orders.length,
    priced: orders.filter((order) => !isLostStatus(order.status) && typeof order.total === "number" && Number.isFinite(order.total)).length,
    revenue: placedRevenue(orders).value,
  };
}

function round2(value: number): number {
  return roundMoney(value);
}

/**
 * Every product's own revenue, from its own lines.
 *
 * A line belongs to the product it names, at the price it was sold at: an order of two products gives
 * each one its line, and neither gets the shipping. A lost order's lines are left out for the same
 * reason its money is: the parcel came back, nothing was sold.
 */
export function productRevenue(
  orders: StoreOrder[],
  lines: StoreLine[],
  capped = false,
  /** product id → the product's own name, from `store_products`. Absent when the row was deleted. */
  names: Map<string, string> = new Map(),
): { ranked: ProductRevenue[]; coverage: ProductCoverage } {
  const live = new Map(orders.filter((order) => !isLostStatus(order.status)).map((order) => [order.id, order]));
  const groups = new Map<string, { name: string; variant: string | null; orders: Set<string>; units: number; revenue: number }>();
  const withLines = new Set<string>();
  let linesWithoutPrice = 0;

  for (const line of lines) {
    // A line whose order is not in this window (or is lost) is not this window's sale.
    if (!live.has(line.order_id)) continue;
    withLines.add(line.order_id);
    const price = typeof line.unit_price === "number" && Number.isFinite(line.unit_price) ? line.unit_price : null;
    if (price === null) {
      linesWithoutPrice += 1;
      continue;
    }
    const qty = typeof line.qty === "number" && Number.isFinite(line.qty) ? line.qty : 0;
    const label = (line.name ?? "").trim();
    const key = line.product_id ?? `name:${label || "—"}`;
    // The product's name first, the line's label second. The label is what the order wrote — usually a
    // variant or a bundle («عبوة واحدة») — and printing it as the product is how the card named
    // something that is not in the catalogue.
    const productName = line.product_id ? names.get(line.product_id) : undefined;
    const current = groups.get(key) ?? {
      name: (productName ?? label) || "منتج من غير اسم",
      variant: productName && label && label !== productName ? label : null,
      orders: new Set<string>(),
      units: 0,
      revenue: 0,
    };
    current.orders.add(line.order_id);
    current.units += qty;
    current.revenue += qty * price;
    groups.set(key, current);
  }

  const ranked = [...groups.entries()]
    .map(([key, group]) => ({
      key,
      name: group.name,
      variant: group.variant,
      orders: group.orders.size,
      units: group.units,
      revenue: round2(group.revenue),
    }))
    .filter((product) => product.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue || b.orders - a.orders);

  return {
    ranked,
    coverage: {
      ordersWithLines: withLines.size,
      ordersWithoutLines: Math.max(0, live.size - withLines.size),
      linesWithoutPrice,
      capped,
    },
  };
}

export function storeReport(
  orders: StoreOrder[],
  now: Date,
  lines: StoreLine[] = [],
  linesCapped = false,
  /** product id → the product's own name, so «أفضل منتج» names a product and not a package label. */
  productNames: Map<string, string> = new Map(),
): StoreNumbers {
  const cancelled = orders.filter((order) => isLostStatus(order.status)).length;
  const live = orders.filter((order) => !isLostStatus(order.status));
  const revenue = placedRevenue(orders).value;
  const priced = live.filter((order) => order.total !== null);

  const perPhone = new Map<string, number>();
  orders.forEach((order) => {
    const phone = (order.phone ?? "").trim();
    if (!phone) return;
    perPhone.set(phone, (perPhone.get(phone) ?? 0) + 1);
  });

  const products = productRevenue(orders, lines, linesCapped, productNames);

  return {
    placed: orders.length,
    cancelled,
    live: live.length,
    revenue,
    // الأوردرات اللي الإيراد اتحسب منها. اللي إجماليه مش مسجّل مش صفر: مش داخل في المجموع، ومعدود هنا
    // عشان الشاشة تقول كام أوردر الرقم مغطيهمش.
    priced: priced.length,
    // The same average the dashboard prints, from the same function: live orders, over the ones that
    // carry a value, and `null` — not zero — when nothing carries one.
    aov: averageOrder(orders).value,
    customers: perPhone.size,
    repeatCustomers: [...perPhone.values()].filter((count) => count > 1).length,
    last7: windowOf(within(orders, now, 7)),
    last30: windowOf(within(orders, now, 30)),
    // No priced line is not «zero revenue»: it is «not measured», and the card says so.
    topProduct: products.ranked[0] ?? null,
    products: products.coverage,
  };
}
