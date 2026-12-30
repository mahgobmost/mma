// The shop's own numbers, from the shop's own rows.
//
// The metric catalogue next door answers questions about a campaign: spend, cost per order, margin per
// delivered parcel. Most merchants open this screen with no campaign rows at all, and a dashboard that
// answers only campaign questions reads as «مش مقاس» everywhere. These numbers come from landing_orders
// alone: how many orders, how much money, what an average order is worth, who came back, and which
// product carries the shop. A cancelled order is counted as an order and never as money.
import { normalizeStatus } from "../cod/lifecycle";

export type StoreOrder = {
  phone: string | null;
  status: string;
  total: number | null;
  created_at: string;
  bundle?: string | null;
};

export type StoreWindow = { orders: number; revenue: number };

export type StoreNumbers = {
  placed: number;
  cancelled: number;
  live: number;
  revenue: number;
  aov: number | null;
  customers: number;
  repeatCustomers: number;
  last7: StoreWindow;
  last30: StoreWindow;
  topProduct: { name: string; orders: number; revenue: number } | null;
};

const DAY = 24 * 60 * 60 * 1000;

function isCancelled(status: string): boolean {
  const normal = normalizeStatus(status);
  return normal === "cancelled" || normal === "returned";
}

function within(orders: StoreOrder[], now: Date, days: number): StoreOrder[] {
  const since = now.getTime() - days * DAY;
  return orders.filter((order) => {
    const at = new Date(order.created_at).getTime();
    return Number.isFinite(at) && at >= since;
  });
}

function windowOf(orders: StoreOrder[]): StoreWindow {
  const live = orders.filter((order) => !isCancelled(order.status));
  return { orders: orders.length, revenue: live.reduce((sum, order) => sum + (order.total ?? 0), 0) };
}

/** An order's line reads «اسم المنتج × ٢ · كود EID10» — the product is the part before the ×. */
export function productName(bundle: string | null | undefined): string {
  // The quantity follows a ×, and a coupon rides after «· كود» — everything else is the product's own
  // name, including the «·» a merchant uses inside it («بروتين واي — ٢ كجم · شوكولاتة»).
  const line = (bundle ?? "").split("×")[0] ?? "";
  return line.replace(/·\s*كود.*$/, "").trim();
}

export function storeReport(orders: StoreOrder[], now: Date): StoreNumbers {
  const cancelled = orders.filter((order) => isCancelled(order.status)).length;
  const live = orders.filter((order) => !isCancelled(order.status));
  const revenue = live.reduce((sum, order) => sum + (order.total ?? 0), 0);
  const priced = live.filter((order) => order.total !== null);

  const perPhone = new Map<string, number>();
  orders.forEach((order) => {
    const phone = (order.phone ?? "").trim();
    if (!phone) return;
    perPhone.set(phone, (perPhone.get(phone) ?? 0) + 1);
  });

  // A product is «best» by the money it brought, not by how often it was ordered: three cheap orders
  // are not better than one that pays the rent.
  const perProduct = new Map<string, { orders: number; revenue: number }>();
  live.forEach((order) => {
    const name = productName(order.bundle);
    if (!name) return;
    const current = perProduct.get(name) ?? { orders: 0, revenue: 0 };
    perProduct.set(name, { orders: current.orders + 1, revenue: current.revenue + (order.total ?? 0) });
  });
  const top = [...perProduct.entries()].sort((a, b) => b[1].revenue - a[1].revenue)[0];

  return {
    placed: orders.length,
    cancelled,
    live: live.length,
    revenue,
    aov: priced.length ? Math.round((priced.reduce((sum, order) => sum + (order.total ?? 0), 0) / priced.length) * 100) / 100 : null,
    customers: perPhone.size,
    repeatCustomers: [...perPhone.values()].filter((count) => count > 1).length,
    last7: windowOf(within(orders, now, 7)),
    last30: windowOf(within(orders, now, 30)),
    topProduct: top ? { name: top[0], orders: top[1].orders, revenue: top[1].revenue } : null,
  };
}
