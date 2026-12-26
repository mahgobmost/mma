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

export const COD_STATUSES = ["new", "confirmed", "shipped", "delivered", "returned", "cancelled"] as const;
export type CodStatus = (typeof COD_STATUSES)[number];

export const STATUS_LABELS: Record<CodStatus, string> = {
  new: "جديد",
  confirmed: "مؤكد",
  shipped: "اتشحن",
  delivered: "اتسلّم",
  returned: "رجع",
  cancelled: "ملغي",
};

/** Where a move into this status is recorded. `new` is the state an order is born in, so it has none. */
const STAMP_FIELD: Record<CodStatus, string | null> = {
  new: null,
  confirmed: "confirmed_at",
  shipped: "shipped_at",
  delivered: "delivered_at",
  returned: "returned_at",
  cancelled: "cancelled_at",
};

/** What may follow what. A move not listed is refused with both ends named. */
const ALLOWED: Record<CodStatus, CodStatus[]> = {
  // `new → shipped` is real: a desk that never makes the confirmation call still hands the parcel to
  // the courier, and a waybill recorded on a fresh order has to be able to say so. It is not a
  // shortcut around `confirmed` — the row simply never had one.
  new: ["confirmed", "shipped", "cancelled"],
  confirmed: ["shipped", "cancelled"],
  shipped: ["delivered", "returned"],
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
  confirmed: "confirmed",
  مؤكد: "confirmed",
  "تم التأكيد": "confirmed",
  shipped: "shipped",
  "تم الشحن": "shipped",
  delivered: "delivered",
  "تم التسليم": "delivered",
  "مسلّم": "delivered",
  "مسلم": "delivered",
  returned: "returned",
  "مرتجع": "returned",
  refused: "returned",
  "مرفوض": "returned",
  cancelled: "cancelled",
  canceled: "cancelled",
  "ملغي": "cancelled",
  "ملغى": "cancelled",
};

export function normalizeStatus(raw: string): CodStatus | null {
  const key = (raw ?? "").trim().toLowerCase();
  if (!key) return null;
  return ALIASES[key] ?? ALIASES[(raw ?? "").trim()] ?? null;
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

/** The statuses a shipped parcel can end in — the denominator of the delivery rate. */
export function isArrivalPending(status: CodStatus): boolean {
  return status === "shipped";
}

export function isArrived(status: CodStatus): boolean {
  return status === "delivered" || status === "returned";
}
