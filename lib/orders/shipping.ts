// What the store charges to each governorate, and what an order adds up to. The list is the merchant's
// own (settings → الشحن), one row per governorate; a governorate with no rate is zero, which the page
// prints as free shipping. Nothing here invents a price.
import { GOVERNORATES } from "./governorates";
import { roundMoney } from "../money/round";

export type ShippingRow = { governorate: string; price: number; is_free?: boolean | null };

/** A rate as a usable number: finite and never negative. Anything else counts as zero. */
export function rateValue(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return roundMoney(n);
}

/**
 * Rows from the database, keyed by governorate.
 *
 * A zero row is dropped rather than kept as free shipping. The settings screen stores an empty box as a
 * deleted row and a typed zero as free delivery, but shops saved before that distinction carry a zero
 * for every governorate they never priced — and a shop that reads those as free delivery gives away the
 * shipping on twenty governorates. A place with no price here has no key, so the shop says it does not
 * deliver there and the order is refused, which the merchant can fix in settings in a moment.
 */
export function rateMap(rows: ShippingRow[] | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  for (const row of rows ?? []) {
    if (!row || typeof row.governorate !== "string") continue;
    const price = rateValue(row.price);
    // Zero is kept only when the merchant ticked «مجاني»: the number alone cannot tell free delivery from
    // a governorate she never priced, and reading the second as the first gave away the shipping.
    if (price <= 0 && row.is_free !== true) continue;
    out[row.governorate] = price;
  }
  return out;
}

/**
 * The rate for one governorate, and whether the merchant ever set one.
 *
 * `price` is `null` when there is no rate, not `0`. A zero is a number the merchant chose — free
 * delivery — and an unset rate is the absence of a number; the two were written as the same zero, so an
 * order to a governorate nobody priced went through with free delivery and no report could see the
 * missing money. Every path refuses an unset rate now (the shopfront with `422 no_rate`, the manual
 * order form before it saves), and this function says which case it is instead of guessing.
 */
export function recordedRate(
  rates: Record<string, number> | null | undefined,
  governorate: string,
): { price: number | null; recorded: boolean } {
  const raw = rates?.[governorate];
  if (raw === undefined || raw === null) return { price: null, recorded: false };
  return { price: rateValue(raw), recorded: true };
}

/**
 * What the shop charges today. The settings screen writes the `shipping_rates` table; the store used to
 * read a copy baked into the page body at publish time, so a rate saved in settings never reached a
 * shop that was never republished — every governorate answered «not shipped». The table is the truth
 * now, and the page's own copy is only the fallback for a read that fails.
 */
export async function liveRates(
  reader: {
    from: (table: string) => any;
    rpc?: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
  },
  workspaceId: string,
  published?: Record<string, number> | null,
): Promise<Record<string, number>> {
  return (await liveRatesWithSource(reader, workspaceId, published)).rates;
}

/**
 * The same read, and the name of the place the numbers came from.
 *
 * A rate that looks right and a rate that came from a page nobody republished since are the same number on
 * the screen and a different answer in the order. The name travels with the rates so an order can say
 * `shipping_rates` or `page_body` in its own answer, and a report can be checked by name instead of by
 * guessing which copy the shop happened to read.
 */
export async function liveRatesWithSource(
  reader: {
    from: (table: string) => any;
    rpc?: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
  },
  workspaceId: string,
  published?: Record<string, number> | null,
): Promise<{ rates: Record<string, number>; source: "rpc" | "table" | "page" | "none" }> {
  // The shop reads as a visitor, and the table is closed to visitors: the function answers for a
  // workspace that has a published store, which is exactly the case the shopfront is in.
  try {
    const viaRpc = await reader.rpc?.("store_shipping_rates", { p_ws: workspaceId });
    if (viaRpc && !viaRpc.error && Array.isArray(viaRpc.data) && viaRpc.data.length) {
      return { rates: rateMap(viaRpc.data as ShippingRow[]), source: "rpc" };
    }
  } catch {
    // A database without the function falls through to the table read below.
  }
  try {
    const read = await reader.from("shipping_rates").select("governorate,price,is_free").eq("workspace_id", workspaceId);
    if (!read.error && Array.isArray(read.data) && read.data.length) return { rates: rateMap(read.data as ShippingRow[]), source: "table" };
  } catch {
    // A reader without the table or the permission falls through to the page's copy.
  }
  return { rates: published ?? {}, source: published && Object.keys(published).length ? "page" : "none" };
}

/**
 * The shop's two delivery rules — «شحن مجاني فوق» and «رسوم الدفع عند الاستلام» — read the same way the
 * rates are.
 *
 * The rates moved to `shipping_rates` and the storefront reads them live; the two rules stayed behind in
 * the page body, where the settings screen writes them. With more than one store in a workspace the
 * screen can only write one page, and every other store keeps reading its own copy — which, for a shop
 * that never had rules, is no rules at all: free delivery and the cash fee silently vanish from the
 * order. Nothing here invents a number: a live source is used when the database has one, and the page's
 * own copy is the fallback for a database that does not (yet).
 */
export async function liveShippingRules(
  reader: {
    from: (table: string) => any;
    rpc?: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
  },
  workspaceId: string,
  published?: { freeOver?: number | null; codFee?: number | null } | null,
): Promise<{ freeOver: number | null; codFee: number | null; source: "rpc" | "table" | "page" }> {
  const clean = (raw: unknown): { freeOver: number | null; codFee: number | null } => {
    const value = (raw ?? {}) as { free_over?: unknown; cod_fee?: unknown; freeOver?: unknown; codFee?: unknown };
    const num = (input: unknown): number | null => {
      const n = Number(input);
      return input === null || input === undefined || input === "" || !Number.isFinite(n) || n <= 0 ? null : roundMoney(n);
    };
    return { freeOver: num(value.free_over ?? value.freeOver), codFee: num(value.cod_fee ?? value.codFee) };
  };
  try {
    const viaRpc = await reader.rpc?.("store_shipping_rules", { p_ws: workspaceId });
    if (viaRpc && !viaRpc.error && viaRpc.data) {
      const row = Array.isArray(viaRpc.data) ? viaRpc.data[0] : viaRpc.data;
      if (row) return { ...clean(row), source: "rpc" };
    }
  } catch {
    // A database without the function falls through to the table read below.
  }
  try {
    const read = await reader.from("store_shipping_rules").select("free_over,cod_fee").eq("workspace_id", workspaceId).maybeSingle();
    if (!read.error && read.data) return { ...clean(read.data), source: "table" };
  } catch {
    // A reader without the table or the permission falls through to the page's copy.
  }
  const page = clean(published);
  return { ...page, source: "page" };
}

/** The 27 governorates in page order with their rate, so the form and the settings screen agree. */
export function shippingRows(rates?: Record<string, number> | null): Array<[string, number]> {
  // Only the governorates that carry a price: a zero written into a published page is read back as free
  // delivery by every screen that falls back to it.
  return GOVERNORATES.filter((g) => rateValue(rates?.[g]) > 0).map((g) => [g, rateValue(rates?.[g])] as [string, number]);
}

/**
 * What the customer pays: the bundle price times the quantity, plus the governorate's shipping.
 *
 * Rounded to the piastre, not to the pound. `Math.round` on the whole total threw away up to fifty
 * piastres on every order — ٦٩٩٫٧٥ + ٤٥ became ٧٤٥, so the customer paid a quarter pound the shop never
 * asked for, and ٦٩٩٫٢٥ became ٦٩٩, so the shop lost one. Money is rounded once, at the end, and to the
 * smallest unit the currency has. The order's own columns carry piastres now (`0171`: `total` and
 * `shipping` are `numeric(12,2)`), so the number the customer is shown is the number that is stored.
 */
export function orderTotal(bundlePrice: number, quantity: number, shipping: number): number {
  const price = rateValue(bundlePrice);
  const qty = Number.isFinite(quantity) && quantity >= 1 ? Math.floor(quantity) : 1;
  const total = price * qty + rateValue(shipping);
  return roundMoney(total);
}
