// An order's life, as a state machine.
//
// The landing form writes an order with status `new`, and until this existed nothing in the product
// ever moved it. A status that never changes cannot be measured: the delivery rate stays unreadable
// and the COD numbers below it are decoration. So the states, the moves between them and the
// timestamp each move writes live here, as data, and the route only applies them.
//
// Two calls worth naming because they look alike and are not:
// - `cancelled` is the customer changing their mind before the parcel leaves.
// - `returned` is the parcel coming back, whether it was refused at the door or returned later.
//   A refusal is a return, not a cancellation: the shipping was already paid for.

import { orderStateOf } from "../orders/parity";

// The states are the ones the reference platform shows in its orders strip, in its order: an order
// is under review, confirmed, being prepared, waiting for the courier, on its way, delivered, or it
// ended as a cancellation, a return from shipping, a customer-requested return, a return in
// progress, or a completed return. Six of those are new here; the labels are the reference's own.
export const COD_STATUSES = [
  "new",
  "confirmed",
  "preparing",
  "awaiting_shipment",
  "shipped",
  "delivered",
  "cancelled",
  "shipment_returned",
  "return_requested",
  "returning",
  "returned",
] as const;
export type CodStatus = (typeof COD_STATUSES)[number];

/**
 * What each state is called on screen — the desk's own words, from `lib/orders/parity.ts`.
 *
 * This was a second copy of the same eleven names, and a second copy is a name that drifts: the COD
 * screen and the storefront's order page read from here, the orders table reads from there, and one
 * edit to either would have made the same parcel «تم الإرجاع» on one screen and something else on
 * the next. Derived, not copied.
 */
/**
 * The states an order has reached once it is confirmed.
 *
 * The desk's vocabulary, in the order the parcel walks it: confirmed, being prepared, waiting for the
 * courier, on its way, delivered, and every way a parcel comes back. A status is the order's current
 * state, not its history, so the confirmation step counts everything that got past it — otherwise the
 * funnel reads as if delivery happened without confirmation.
 *
 * This list used to be written twice: once here in the COD report and once in the CEO board with its
 * own spellings, so the same week's confirmation rate was two numbers. It is one list now.
 */
export const CONFIRMED_STATES = [
  "confirmed",
  "preparing",
  "awaiting_shipment",
  "shipped",
  "delivered",
  "shipment_returned",
  "return_requested",
  "returning",
  "returned",
] as const satisfies readonly CodStatus[];

/** How many orders got past the confirmation call, from a count per state. */
export function pastConfirmationCount(counts: Partial<Record<CodStatus, number>>): number {
  return CONFIRMED_STATES.reduce((total, state) => total + (counts[state] ?? 0), 0);
}

export const STATUS_LABELS = Object.fromEntries(
  COD_STATUSES.map((key) => [key, orderStateOf(key).label]),
) as Record<CodStatus, string>;

/**
 * Where a move into this status is recorded on the order row. `new` is the state an order is born
 * in, so it has none; the four states the row has no column for are recorded in the parcel's trail
 * (`order_tracking_events`) by the route, which is the only history that ever claimed to be complete.
 */
const STAMP_FIELD: Record<CodStatus, string | null> = {
  new: null,
  confirmed: "confirmed_at",
  preparing: null,
  awaiting_shipment: null,
  shipped: "shipped_at",
  delivered: "delivered_at",
  cancelled: "cancelled_at",
  shipment_returned: null,
  return_requested: null,
  returning: null,
  // `returned_at` **مش** هنا: الكاتب الوحيد له هو `order_mark_returned` (0404) — بتكتب الحدث
  // في `order_tracking_events` وتختم التاريخ في نفس الترانسكشن، بشرط إنه فاضي. أي كتابة من هنا
  // كانت بتدهس التاريخ اللي اتسجل من الاستلام، والمسارين يختلفوا على نفس الحقل.
  returned: null,
};

/** What may follow what. A move not listed is refused with both ends named. */
const ALLOWED: Record<CodStatus, CodStatus[]> = {
  // `new → shipped` is real: a desk that never makes the confirmation call still hands the parcel to
  // the courier, and a waybill recorded on a fresh order has to be able to say so. It is not a
  // shortcut around `confirmed` — the row simply never had one.
  new: ["confirmed", "preparing", "shipped", "cancelled"],
  confirmed: ["preparing", "awaiting_shipment", "shipped", "cancelled"],
  preparing: ["awaiting_shipment", "shipped", "cancelled"],
  awaiting_shipment: ["shipped", "shipment_returned", "cancelled"],
  // A parcel the courier brings back is either re-sent or closed as a return; a return the customer
  // asked for starts a return in progress, and a delivery can still end as a return later.
  // A parcel already with the courier is still the customer's until it is in her hands: the desk
  // takes that call every day ("العميل اتصل يلغي قبل ما يستلم"). Cancelling it records
  // `cancelled_at` and is the customer changing her mind; a parcel that comes back anyway is
  // `shipment_returned`, and one she refuses at the door is a return, not a cancellation.
  // `new` مسموح من `shipped` لسبب واحد: الرقم اللي قال «اتشحن» طلع غلط. الرجوع بيتحكم فيه مسار
  // الحالة (سبب مكتوب + مفيش فلوس ولا مرتجع)، ومش بيفتح شحن تاني — `ship_attempts` مابينزلش.
  shipped: ["delivered", "shipment_returned", "return_requested", "cancelled", "new"],
  shipment_returned: ["shipped", "returned"],
  return_requested: ["returning", "delivered"],
  returning: ["returned"],
  delivered: ["returned"],
  returned: [],
  cancelled: [],
};

/**
 * The spellings already in the rows. The dashboard and the order form were written before this
 * table existed, so older rows carry Arabic and American spellings; reading them as unknown would
 * drop real orders out of the funnel.
 */
const ALIASES: Record<string, CodStatus> = {
  new: "new",
  جديد: "new",
  "تحت المراجعة": "new",
  confirmed: "confirmed",
  مؤكد: "confirmed",
  "تم التأكيد": "confirmed",
  preparing: "preparing",
  "قيد التجهيز للشحن": "preparing",
  awaiting_shipment: "awaiting_shipment",
  "بانتظار الشحن": "awaiting_shipment",
  shipped: "shipped",
  "تم الشحن": "shipped",
  "قيد التوصيل": "shipped",
  delivered: "delivered",
  "تم التسليم": "delivered",
  "تم التوصيل": "delivered",
  "مسلّم": "delivered",
  "مسلم": "delivered",
  returned: "returned",
  "مرتجع": "returned",
  "تم الإرجاع": "returned",
  "تم الارجاع": "returned",
  refused: "returned",
  "مرفوض": "returned",
  cancelled: "cancelled",
  canceled: "cancelled",
  "ملغي": "cancelled",
  "ملغى": "cancelled",
  "تم إلغاء الطلب": "cancelled",
  shipment_returned: "shipment_returned",
  "مرتجع من الشحن": "shipment_returned",
  return_requested: "return_requested",
  "العميل طلب الإرجاع": "return_requested",
  returning: "returning",
  "جاري الإرجاع": "returning",
};

export function normalizeStatus(raw: string): CodStatus | null {
  const key = (raw ?? "").trim().toLowerCase();
  if (!key) return null;
  return ALIASES[key] ?? ALIASES[(raw ?? "").trim()] ?? null;
}

/**
 * The delivery rate, defined once: delivered ÷ what actually left the desk.
 *
 * Two screens answering "نسبة التسليم" with different denominators is how a merchant ends up with
 * two truths about the same week. The denominator is the parcels that went out with a courier —
 * shipped, delivered, returned, or back from shipping — because a new or cancelled order never left,
 * and counting it lowers the rate every time someone places an order.
 */
export const DELIVERY_RATE_NOTE = "المتسلّم ÷ (اتشحن + اتسلّم + رجع) — من الأوردرات اللي خرجت مع المندوب";

export function deliveryRate(counts: {
  shipped?: number;
  delivered?: number;
  returned?: number;
  shipment_returned?: number;
}): number | null {
  const delivered = counts.delivered ?? 0;
  const arrivals = (counts.shipped ?? 0) + delivered + (counts.returned ?? 0) + (counts.shipment_returned ?? 0);
  if (!Number.isFinite(delivered) || !Number.isFinite(arrivals) || arrivals <= 0) return null;
  return Math.round((delivered / arrivals) * 1000) / 10;
}

export function isCodStatus(value: string): value is CodStatus {
  return (COD_STATUSES as readonly string[]).includes(value);
}

export type Problem = { code: string; message: string };

/** Is this move legal? An illegal one names where the order is and where it was asked to go. */
export function transitionProblem(fromRaw: string, toRaw: string): Problem | null {
  const from = normalizeStatus(fromRaw);
  const to = normalizeStatus(toRaw);
  if (!to) return { code: "unknown_status", message: `الحالة «${toRaw}» مش معروفة. الحالات: ${COD_STATUSES.join(" · ")}` };
  if (!from) return { code: "unknown_current_status", message: `حالة الأوردر الحالية «${fromRaw}» مش معروفة، فمش هينفع أحرّكه من غير ما أعرف هو فين.` };
  if (from === to) return { code: "already_in_status", message: `الأوردر أصلاً ${STATUS_LABELS[to]}.` };
  if (!ALLOWED[from].includes(to)) {
    return {
      code: "illegal_transition",
      message: `مش ينفع من «${STATUS_LABELS[from]}» لـ«${STATUS_LABELS[to]}». المسموح من هنا: ${ALLOWED[from].map((s) => STATUS_LABELS[s]).join(" · ") || "مفيش — دي حالة نهائية"}`,
    };
  }
  return null;
}

/** The moves a screen may offer from where the order stands. A terminal state offers none. */
export function nextStatuses(fromRaw: string): CodStatus[] {
  const from = normalizeStatus(fromRaw);
  if (!from) return [];
  return [...ALLOWED[from]];
}

export function stampField(to: CodStatus): string | null {
  return STAMP_FIELD[to];
}

/** A status that still has a next step: the ones a caller can move out of. */
export function isOpen(status: CodStatus): boolean {
  return ALLOWED[status].length > 0;
}

/** The statuses a parcel that left the desk can end in — the denominator of the delivery rate. */
export function isArrivalPending(status: CodStatus): boolean {
  return status === "shipped" || status === "awaiting_shipment" || status === "preparing" || status === "shipment_returned";
}

export function isArrived(status: CodStatus): boolean {
  return status === "delivered" || status === "returned";
}
