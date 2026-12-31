// What each order actually sold, priced at its own product's cost.
//
// The COD report charges every delivered parcel a product cost. It used to charge the catalogue's
// average cost to all of them, which is right for a shop with one product and fiction for a shop with
// three: a 400-cost parcel and a 150-cost parcel came out with the same margin, and the average was
// nobody's product. A line knows which product it is, and the brand brain's product row carries the
// cost. The two meet on the name, because that is the only key they share.
//
// An order whose lines cannot be priced — no lines, a line whose product is not in the catalogue, a
// product with no cost — keeps the average, and the report says how many orders were charged that way
// instead of presenting the average as their own cost.

import { roundMoney } from "../money/round";

export type UnitLine = {
  order_id: string;
  /** The product name as the line wrote it. */
  name: string | null;
  qty: number;
};

export type OrderCosts = {
  /** Order id → the cost of the products it sold, summed. Only for orders whose every line was priced. */
  byOrder: Map<string, number>;
  /** Orders whose lines did not price: no line rows, a product missing from the catalogue, or a cost that is not a number. */
  unpriced: number;
};

/** Names are typed by hand on both sides: fold the spacing and the case before comparing them. */
export function productKey(name: unknown): string {
  return typeof name === "string" ? name.trim().replace(/\s+/g, " ").toLowerCase() : "";
}

function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    // «على حسب» strips to an empty string, and Number("") is 0 — a cost of zero and a margin above
    // the truth. Without a digit there is no number here.
    const cleaned = value.replace(/[^\d.-]/g, "");
    if (!/\d/.test(cleaned)) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** product name key → its unit cost, from the brand brain's product rows. */
export function catalogueCosts(products: Array<Record<string, unknown>>): Map<string, number> {
  const costs = new Map<string, number>();
  for (const product of products) {
    const key = productKey(product.name);
    const cost = number(product.cost);
    // A product with no cost is not a product with a zero cost: it stays out of the map, so the
    // orders that sold it are counted as unpriced instead of priced at nothing.
    if (key && cost !== null) costs.set(key, cost);
  }
  return costs;
}

/**
 * The cost of the products each order sold. An order is priced only when every one of its lines met
 * a product with a cost: half a cost is not a cost, and adding up the lines that matched would
 * understate the parcel.
 */
export function orderUnitCosts(lines: UnitLine[], products: Array<Record<string, unknown>>): OrderCosts {
  const costs = catalogueCosts(products);
  const totals = new Map<string, number>();
  const broken = new Set<string>();
  const seen = new Set<string>();
  for (const line of lines) {
    seen.add(line.order_id);
    const cost = costs.get(productKey(line.name));
    const qty = Number.isFinite(line.qty) && line.qty > 0 ? line.qty : null;
    if (cost === undefined || qty === null) {
      broken.add(line.order_id);
      continue;
    }
    totals.set(line.order_id, (totals.get(line.order_id) ?? 0) + cost * qty);
  }
  const byOrder = new Map<string, number>();
  let unpriced = 0;
  for (const orderId of seen) {
    const total = totals.get(orderId);
    if (broken.has(orderId) || total === undefined) unpriced += 1;
    else byOrder.set(orderId, roundMoney(total));
  }
  return { byOrder, unpriced };
}
