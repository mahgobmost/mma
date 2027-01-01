// The orders desk, in the reference's own words.
//
// The owner asked for the orders screen to read exactly like the platform he already sells on: the
// same tab strip, the same nine columns, the same two dimensions per order (where the parcel is and
// whether the money arrived), the same two risk tabs. So the vocabulary lives here, in one place,
// copied from that screen rather than paraphrased: eleven order states, five payment states, two
// risk bands.
//
// What this file is not: a second state machine. The moves between states stay in
// `lib/cod/lifecycle.ts`, which the route enforces. This file only decides what a state is called,
// what colour it carries, and which tab a row belongs to.
//
// Colours: the four that the reference store's own rows showed were measured from its live screen
// (under review, confirmed, cancelled, payment failed). The rest follow the same two families the
// reference uses — the state's own hue at 10% for the fill, the solid hue for the text — because its
// rows for those states did not exist to measure.

import { roundMoney } from "../money/round";

export type OrderState = {
  key: string;
  /** The reference's own label, character for character. */
  label: string;
  /** Solid text colour; the pill fill is this hue at 10%. */
  tone: string;
  /** Measured on the reference screen. `false` means the hue follows the same family, unmeasured. */
  measured: boolean;
};

export const ORDER_STATES: OrderState[] = [
  { key: "new", label: "تحت المراجعة", tone: "#F5A700", measured: true },
  { key: "confirmed", label: "تم التأكيد", tone: "#0ABB45", measured: true },
  { key: "preparing", label: "قيد التجهيز للشحن", tone: "#2463EB", measured: false },
  { key: "awaiting_shipment", label: "بانتظار الشحن", tone: "#7C5CFC", measured: false },
  { key: "shipped", label: "قيد التوصيل", tone: "#0E9AF0", measured: false },
  { key: "delivered", label: "تم التوصيل", tone: "#0ABB45", measured: false },
  { key: "cancelled", label: "تم إلغاء الطلب", tone: "#BD1F13", measured: true },
  { key: "shipment_returned", label: "مرتجع من الشحن", tone: "#E8590C", measured: false },
  { key: "return_requested", label: "العميل طلب الإرجاع", tone: "#B45309", measured: false },
  { key: "returning", label: "جاري الإرجاع", tone: "#A57100", measured: false },
  { key: "returned", label: "تم الإرجاع", tone: "#BD1F13", measured: false },
];

export type PaymentState = { key: string; label: string; tone: string; measured: boolean };

export const PAYMENT_STATES: PaymentState[] = [
  { key: "unpaid", label: "في انتظار الدفع", tone: "#A57100", measured: true },
  { key: "paid", label: "تم الدفع", tone: "#0ABB45", measured: false },
  { key: "payment_failed", label: "فشل الدفع", tone: "#667085", measured: true },
  { key: "refund_pending", label: "في انتظار الاسترداد", tone: "#B45309", measured: false },
  // One name for one fact. The derived label on the list and the order page says «مردود للعميل», and the
  // tab and the dropdown said «تم استرداد المبلغ» — two names for the same state on the same screen.
  { key: "refunded", label: "مردود للعميل", tone: "#BD1F13", measured: false },
];

/** Spellings the rows already carry. `canceled` is the same state as `cancelled`. */
const ORDER_ALIASES: Record<string, string> = {
  canceled: "cancelled",
  "تم الشحن": "shipped",
  "مسلّم": "delivered",
  "مسلم": "delivered",
  "تم التسليم": "delivered",
  "مرفوض": "returned",
  refused: "returned",
  "مرتجع": "returned",
  "ملغي": "cancelled",
  "ملغى": "cancelled",
};

export function normalizeOrderState(raw: string): string {
  const key = (raw ?? "").trim();
  return ORDER_ALIASES[key] ?? ORDER_ALIASES[key.toLowerCase()] ?? key;
}

export function orderStateOf(raw: string): OrderState {
  const key = normalizeOrderState(raw);
  const found = ORDER_STATES.find((state) => state.key === key);
  if (found) return found;
  // A state this file does not know is shown as the row wrote it, never dressed as a known one.
  return { key, label: raw || "—", tone: "#667085", measured: false };
}

export function normalizePaymentState(raw: string | null | undefined): string {
  const key = (raw ?? "").trim();
  if (!key) return "unpaid";
  const found = PAYMENT_STATES.find((state) => state.key === key);
  return found ? found.key : "unpaid";
}

const UNPAID: PaymentState = { key: "unpaid", label: "في انتظار الدفع", tone: "#A57100", measured: true };

export function paymentStateOf(raw: string | null | undefined): PaymentState {
  const key = normalizePaymentState(raw);
  return PAYMENT_STATES.find((state) => state.key === key) ?? UNPAID;
}

/**
 * The payment line a cash-on-delivery order actually deserves.
 *
 * A COD order carries no `payment_state` — the money is collected by the courier — so it used to read
 * «في انتظار الدفع» even after it was delivered and the cash was in hand. That is the wrong answer on
 * the screen a merchant reconciles her day from. This reads the method and the order's own state:
 * a delivered COD order has been collected; one still moving has not yet.
 */
export function paymentStateFor(
  raw: string | null | undefined,
  orderState: string | null | undefined,
  method: string | null | undefined,
): PaymentState {
  const paid = (raw ?? "").trim();
  if (paid) return paymentStateOf(paid);
  const isCod = (method ?? "").trim().toLowerCase() === "cod";
  if (!isCod) return paymentStateOf(paid);
  const delivered = normalizeOrderState(orderState ?? "") === "delivered";
  return delivered
    ? { key: "cod_collected", label: "الدفع عند الاستلام — اتحصّل", tone: "#0ABB45", measured: true }
    : { key: "cod_pending", label: "الدفع عند الاستلام — لسه", tone: "#A57100", measured: true };
}

/**
 * The payment line, with the money that went back in it.
 *
 * An order whose whole takings were refunded still carried «تم الدفع» above a money block that read
 * «مردود للعميل −399 · الصافي 0»: the badge said the shop was paid, and the shop was not. A partial refund
 * is different — the shop kept some of it — so the paid label stays and the block says how much came back.
 */
export function paymentStateWithRefunds(
  base: PaymentState,
  money: { refunds: number; refunded: number; net: number | null },
): PaymentState {
  if (money.refunds <= 0 || money.refunded <= 0) return base;
  // Nothing left is a full refund; something left is a partial one, and the shop kept the rest. The list
  // and the export built their own labels for these two cases — «مردود للعميل» and «مردود جزئيًا» as string
  // literals in a screen — so one order could read one way in the list and another on its own page.
  // What was collected is unknown, so how much is left is unknown too: the state stays what the row says
  // rather than becoming a claim about the difference.
  if (money.net === null) return base;
  if (money.net > 0) {
    return { ...base, key: "refunded_partly", label: "مردود جزئيًا", tone: "#B45309" };
  }
  return { ...base, key: "refunded_here", label: "مردود للعميل", tone: "#BD1F13" };
}

// --- tabs ----------------------------------------------------------------------------------------

export type Tab = { id: string; label: string; kind: "all" | "status" | "payment" | "risk" | "archived" };

/**
 * The strip, in the reference's order: every order, then the eleven order states, then the five
 * payment states, then the two risk bands.
 */
export const TABS: Tab[] = [
  { id: "all", label: "كل الطلبات", kind: "all" },
  ...ORDER_STATES.map((state) => ({ id: `status:${state.key}`, label: state.label, kind: "status" as const })),
  ...PAYMENT_STATES.map((state) => ({ id: `payment:${state.key}`, label: state.label, kind: "payment" as const })),
  // الأرشفة كانت بتشيل الأوردر من القايمة ومفيش تاب بيرجّعه: الأوردر كان بيضيع. التاب ده بيقرا
  // `archived_at is not null` من نفس الدالة (`p_archived`).
  { id: "archived", label: "المؤرشف", kind: "archived" },
  { id: "risk:moderate", label: "مخاطر متوسطة", kind: "risk" },
  { id: "risk:high", label: "مخاطر عالية", kind: "risk" },
];

// --- risk ----------------------------------------------------------------------------------------

export type RiskLevel = "new" | "low" | "moderate" | "high";

export type Risk = { level: RiskLevel; label: string; tone: string };

/**
 * The reference's delivery-rate badge, on the only history an order desk actually has: how many of
 * this phone's parcels arrived and how many came back. No history is not "low" — it is a new
 * customer, and it says so.
 *
 * The two cut-offs are this screen's own choice, not the reference's: it shows a badge and two risk
 * tabs but not the numbers behind them, so the bands are set where a COD desk can defend them.
 */
export function riskOf(history: { delivered: number; returned: number }): Risk {
  const arrived = Math.max(0, history.delivered);
  const came = Math.max(0, history.returned);
  const settled = arrived + came;
  if (settled === 0) return { level: "new", label: "مفيش طلبات سابقة", tone: "#98A2B3" };
  const rate = arrived / settled;
  if (rate >= 0.7) return { level: "low", label: "مرتفعة", tone: "#0ABB45" };
  if (rate >= 0.4) return { level: "moderate", label: "متوسطة", tone: "#F5A700" };
  return { level: "high", label: "منخفضة", tone: "#BD1F13" };
}

/** The reference names the band by the customer's delivery rate: «مرتفعة» is the good one. */
export function riskTabOf(risk: Risk): "risk:moderate" | "risk:high" | null {
  if (risk.level === "moderate") return "risk:moderate";
  if (risk.level === "high") return "risk:high";
  return null;
}

// --- filtering -----------------------------------------------------------------------------------

export type OrderLike = {
  status: string;
  payment_status?: string | null;
};

export function matchesTab(order: OrderLike, tabId: string, risk?: Risk): boolean {
  if (tabId === "all" || !tabId) return true;
  const [kind, value] = tabId.split(":");
  if (kind === "status") return normalizeOrderState(order.status) === value;
  if (kind === "payment") return normalizePaymentState(order.payment_status) === value;
  if (kind === "risk") return risk ? riskTabOf(risk) === tabId : false;
  return true;
}

export function tabCounts(rows: (OrderLike & { risk?: Risk })[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const tab of TABS) counts[tab.id] = 0;
  for (const row of rows) {
    for (const tab of TABS) if (matchesTab(row, tab.id, row.risk)) counts[tab.id] = (counts[tab.id] ?? 0) + 1;
  }
  return counts;
}

// --- formatting ----------------------------------------------------------------------------------

// Two decimals, because the order row carries piastres: `numeric(12,2)` stores 620.83, and a formatter
// that prints 621 shows the merchant a total that does not match the invoice, the drawer or the bank.
// Trailing zeros are still dropped, so 699 reads 699.
const AMOUNT = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

/** The reference prints the figure and the currency beside it: `699 ج.م`, `4,786 ج.م`. */
export function formatAmount(value: number | null | undefined, currency = "ج.م"): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${AMOUNT.format(value)} ${currency}`;
}

/** The amount column, where the reference prints the figure and the currency as one string. */
export function amountCell(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${AMOUNT.format(value)} ج.م`;
}

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * The date column prints the day and the clock on two lines. The zone is the reader's by default (a
 * desk reads its own clock); a caller that must print one zone — a test, or a report pinned to the
 * store's time — passes it.
 *
 * Both halves are the Arabic shape the rest of the page uses, with Latin digits like the money:
 * «26 ديسمبر 2026» over «6:43 م». One screen must not mix «1,300 ج.م» with «١٢/٢٦».
 */
export function stampParts(iso: string | null | undefined, timeZone?: string): { date: string; time: string } {
  const parts = arabicParts(iso, timeZone);
  if (!parts) return { date: "—", time: "" };
  return parts;
}

/** The session rows say the same moment the same way as every other stamp on the page. */
export function sessionStamp(iso: string | null | undefined, timeZone?: string): string {
  return arabicStamp(iso, timeZone);
}

/** The line under the order number: «تم الطلب في 26 ديسمبر 2026 في 6:43 م». */
export function orderedAtLine(iso: string | null | undefined, timeZone?: string): string {
  const stamp = arabicStamp(iso, timeZone);
  return stamp ? `تم الطلب في ${stamp}` : "";
}

/** The Arabic month names, in order, as this page writes them: «ديسمبر», not «12». */
const ARABIC_MONTHS = [
  "يناير",
  "فبراير",
  "مارس",
  "أبريل",
  "مايو",
  "يونيو",
  "يوليو",
  "أغسطس",
  "سبتمبر",
  "أكتوبر",
  "نوفمبر",
  "ديسمبر",
];

/**
 * A moment the way this page says it in Arabic: «٢٧ ديسمبر ٢٠٢٦ في ٤:٤١ م».
 *
 * The shape is written out here — month name from the list above, digits mapped by hand — instead of
 * coming from `toLocaleString("ar-EG")`. The locale route follows the runtime's ICU data, so the same
 * code can start printing different Arabic when the runtime changes; this cannot drift. The zone is
 * the reader's unless a caller names one.
 */
export function arabicParts(iso: string | null | undefined, timeZone?: string): { date: string; time: string } | null {
  if (!iso) return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(at);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  const month = ARABIC_MONTHS[Number(pick("month")) - 1];
  if (!month) return null;
  const period = pick("dayPeriod").toUpperCase() === "AM" ? "ص" : "م";
  return {
    date: `${pick("day")} ${month} ${pick("year")}`,
    time: `${pick("hour")}:${pick("minute")} ${period}`,
  };
}

/** The one-line form of the same moment: «30 ديسمبر 2026 في 8:41 ص». */
export function arabicStamp(iso: string | null | undefined, timeZone?: string): string {
  const parts = arabicParts(iso, timeZone);
  return parts ? `${parts.date} في ${parts.time}` : "";
}

/** How long a visitor spent before ordering, as the session card prints it: `03:21`. */
export function durationLabel(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return "—";
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    return `${pad(hours)}:${pad(minutes % 60)}:${pad(rest)}`;
  }
  return `${pad(minutes)}:${pad(rest)}`;
}

/** A field the order never recorded is said out loud, never filled with a zero. */
export const NOT_RECORDED = "مش متسجل";

/**
 * Where the customer's money stands, in one sentence for the tracking page.
 *
 * The tracking page answered the status only — «اتسلّم» — and a customer whose cash had already gone back
 * read that her parcel arrived and heard nothing about the refund. The refund is a row in `store_returns`,
 * not a value of `payment_status`, so this reads both: what came back first, then whether the cash was
 * collected at all.
 *
 * One function, so the shop's screens and the customer's page cannot answer differently about the same
 * order. An order with nothing to say about money returns an empty string, and the caller prints the
 * status alone rather than a zero dressed as a fact.
 */
export function customerMoneyLine(input: {
  status: string | null | undefined;
  payment_status?: string | null;
  total: number | null | undefined;
  refunded?: number | null;
}): string {
  const refunded = input.refunded === null || input.refunded === undefined ? 0 : Number(input.refunded);
  if (Number.isFinite(refunded) && refunded > 0) return `اترد لك ${formatAmount(roundMoney(refunded))}`;
  const status = String(input.status ?? "").trim();
  const paid = String(input.payment_status ?? "").trim();
  // «متحصّل» is a fact about the cash, not about the parcel: the two are separate columns on the order for
  // exactly that reason, and the customer is told both.
  if (paid === "paid" || paid === "collected") return "مستلم — الفلوس اتحصّلت";
  if (status === "delivered" || status === "returned") return "الفلوس لسه ماتحصّلتش";
  return "";
}

/**
 * The door the order came through, in the sheet's own words.
 *
 * `channel` is written by the two order routes: «store» from the storefront and its cart, «landing» from
 * a landing page's own form. Older rows never recorded it, and a sheet that printed `store` to a merchant
 * reading Arabic would be a code in the middle of her file — so the value becomes a word, and a row with
 * no channel says so instead of guessing one.
 */
export function channelLabel(channel: string | null | undefined): string {
  const value = String(channel ?? "").trim().toLowerCase();
  if (value === "store") return "المتجر";
  if (value === "landing") return "صفحة هبوط";
  return NOT_RECORDED;
}
