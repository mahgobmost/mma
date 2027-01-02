// What a keyed request carries into a route.
//
// `middleware.ts` answers the key question once, in front of every API route: a key that does not stand
// is refused there, and one that does is forwarded with its own hash and its organization on two request
// headers. This is the route side of that: it reads the two headers, refuses a request that has neither
// (the v1 API is the key's API — a session token does not open it), and shapes what comes back so a new
// column in a table cannot quietly appear in an answer nobody reviewed.
//
// The hash rides on the request because the read itself is a database function (`api_v1_read`, 0490) that
// proves the key again. A route that trusted the header alone would make the header the password; this
// one cannot, because the function asks the same `verify_api_key` the middleware asked. The middleware
// deletes whatever arrived on those two headers before it sets them, and `worker.mjs` strips them from
// every request that comes from the network, so neither can be typed by a caller.

export const KEY_HASH_HEADER = "x-mma-key-hash";
export const KEY_ORG_HEADER = "x-mma-key-org";

export const V1_LIMIT_DEFAULT = 50;
export const V1_LIMIT_MAX = 200;

export type KeyedCall = { hash: string; organizationId: string };

export type KeyProblem = { status: number; code: string; message: string };

const NO_KEY: KeyProblem = {
  status: 401,
  code: "api_key_required",
  message: "الواجهة دي بتفتح بمفتاح وصول من «المنظمة» ← «مفاتيح الوصول» — التوكن مش بديل للمفتاح هنا.",
};

/** The hash and organization the middleware left, or the refusal a route answers with. */
export function keyedCall(headers: Headers): { ok: true; call: KeyedCall } | { ok: false; problem: KeyProblem } {
  const hash = (headers.get(KEY_HASH_HEADER) ?? "").trim();
  const organizationId = (headers.get(KEY_ORG_HEADER) ?? "").trim();
  if (!hash || !organizationId) return { ok: false, problem: NO_KEY };
  return { ok: true, call: { hash, organizationId } };
}

/**
 * How many rows the caller asked for.
 *
 * Absent, empty, and unreadable all mean the default — a caller who typed something that is not a number
 * gets the ordinary page, not an error about a limit they did not care about. The ceiling is the ceiling:
 * a key cannot ask for the whole table.
 */
export function readLimit(raw: string | null | undefined): number {
  const text = String(raw ?? "").trim();
  if (!text) return V1_LIMIT_DEFAULT;
  const parsed = Number(text);
  if (!Number.isFinite(parsed)) return V1_LIMIT_DEFAULT;
  const whole = Math.floor(parsed);
  if (whole < 1) return 1;
  return Math.min(whole, V1_LIMIT_MAX);
}

/** One order as the API answers it. An allowlist: a column added tomorrow is not in this list. */
export type OrderOut = {
  id: string;
  number: number | null;
  status: string;
  payment_status: string | null;
  total: number | null;
  shipping: number | null;
  fee: number | null;
  discount: number | null;
  currency: string | null;
  customer: string;
  phone: string;
  governorate: string;
  channel: string | null;
  created_at: string;
};

const num = (value: unknown): number | null => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const str = (value: unknown): string => (typeof value === "string" ? value : value === null || value === undefined ? "" : String(value));

export function shapeOrder(row: Record<string, unknown>): OrderOut {
  return {
    id: str(row.id),
    number: row.order_no === null || row.order_no === undefined ? null : num(row.order_no),
    status: str(row.status),
    payment_status: row.payment_status === null || row.payment_status === undefined ? null : str(row.payment_status),
    total: num(row.total),
    shipping: num(row.shipping),
    fee: num(row.fee),
    discount: num(row.discount),
    currency: row.currency === null || row.currency === undefined ? null : str(row.currency),
    customer: str(row.name),
    phone: str(row.phone),
    governorate: str(row.governorate),
    channel: row.channel === null || row.channel === undefined ? null : str(row.channel),
    created_at: str(row.created_at),
  };
}

export type ProductOut = {
  id: string;
  name: string;
  price: number | null;
  sale_price: number | null;
  currency: string | null;
  stock: number | null;
  active: boolean;
  sku: string | null;
  product_url: string | null;
};

export function shapeProduct(row: Record<string, unknown>): ProductOut {
  return {
    id: str(row.id),
    name: str(row.name),
    price: num(row.price),
    sale_price: num(row.sale_price),
    currency: row.currency === null || row.currency === undefined ? null : str(row.currency),
    stock: num(row.stock),
    active: row.active === true,
    sku: row.sku === null || row.sku === undefined ? null : str(row.sku),
    product_url: row.product_url === null || row.product_url === undefined ? null : str(row.product_url),
  };
}
