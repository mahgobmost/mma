// How many a shop will sell in one order — a number the page published, not one the browser sends.
//
// A page that says «٥ قطع للعميل» and a form that accepts ٥٠ is a promise the shop breaks on its own
// screen. The limit therefore travels with the page's own options, and the two order routes read it
// from the published row. A value in the request would be a suggestion from the buyer: anyone can edit
// a JSON body, and a limit that the buyer can raise is not a limit.
//
// Absent means «no limit the merchant set», and the ceiling that remains is the one the shop could
// actually deliver — not a business rule, a sanity rule.
export const MAX_REASONABLE_QTY = 999;

export type QtyLimits = { min: number; max: number };

function whole(value: unknown): number | null {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return null;
  return Math.floor(n);
}

export function qtyLimitsFrom(options: unknown): QtyLimits {
  const o = options as { minQty?: unknown; maxQty?: unknown } | null;
  const min = whole(o?.minQty);
  const max = whole(o?.maxQty);
  const low = min !== null && min >= 1 ? Math.min(min, MAX_REASONABLE_QTY) : 1;
  const high = max !== null && max >= 1 ? Math.min(max, MAX_REASONABLE_QTY) : MAX_REASONABLE_QTY;
  // A page that says «من 5 لـ3» is a typo, not a rule: the floor wins and the ceiling follows it.
  return { min: low, max: Math.max(low, high) };
}

export type QtyProblem = { code: string; message: string };

export function qtyProblem(quantity: number, limits: QtyLimits): QtyProblem | null {
  if (!Number.isFinite(quantity) || Math.floor(quantity) !== quantity) {
    return { code: "qty_not_whole", message: "الكمية لازم تكون رقم صحيح." };
  }
  if (quantity < limits.min) {
    return { code: "qty_below_min", message: `أقل كمية للطلب ${limits.min} — زوّد الكمية وجرّب تاني.` };
  }
  if (quantity > limits.max) {
    return { code: "qty_above_max", message: `أقصى كمية في الأوردر ${limits.max} — قلّل الكمية وجرّب تاني.` };
  }
  return null;
}

/**
 * The biggest number the settings screen may write into either box.
 *
 * It is the same ceiling the order route applies (`MAX_REASONABLE_QTY`), imported rather than repeated: a
 * shop that could type 5000 in the box would publish a page promising 5000 while the route refused 1000,
 * and the merchant would have no way to see the two numbers disagree.
 */
export const QTY_SETTING_MAX = MAX_REASONABLE_QTY;

/**
 * What the two boxes on the settings screen hold, read from the page's own options.
 *
 * Empty means «the shop did not set it», and that is not the same as one or as the ceiling: an empty box is
 * a limit nobody promised, and the storefront says nothing about it.
 */
export function qtyFieldsFrom(options: unknown): { min: string; max: string } {
  const o = options as { minQty?: unknown; maxQty?: unknown } | null;
  const box = (value: unknown): string => {
    const n = typeof value === "number" ? value : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
    return Number.isFinite(n) && n >= 1 ? String(Math.floor(n)) : "";
  };
  return { min: box(o?.minQty), max: box(o?.maxQty) };
}

/**
 * The sentence the merchant reads when the two boxes cannot both be true, or null when they can.
 *
 * Shared by the server (`settingsPatch`) and the screen so the screen never accepts a number the route
 * refuses after the round trip, and so a refusal names the box she has to change instead of the pair.
 */
export function qtySettingProblem(min: number | null, max: number | null): { field: "minQty" | "maxQty"; reason: string } | null {
  const outOfRange = (value: number): boolean => !Number.isFinite(value) || !Number.isInteger(value) || value < 1 || value > QTY_SETTING_MAX;
  if (min !== null && outOfRange(min)) {
    return { field: "minQty", reason: `رقم صحيح من 1 لـ${QTY_SETTING_MAX} — أو سيبها فاضية لو مفيش حد أدنى` };
  }
  if (max !== null && outOfRange(max)) {
    return { field: "maxQty", reason: `رقم صحيح من 1 لـ${QTY_SETTING_MAX} — أو سيبها فاضية لو مفيش حد أقصى` };
  }
  // «من 10 لـ3» is a typo, not a rule. The runtime already lets the floor win, but a shop should not publish
  // a page whose own numbers contradict each other and find out at checkout.
  if (min !== null && max !== null && min > max) {
    return { field: "maxQty", reason: `الحد الأقصى لازم يكون ${min} أو أكتر — ده الحد الأدنى اللي كتبته` };
  }
  return null;
}
