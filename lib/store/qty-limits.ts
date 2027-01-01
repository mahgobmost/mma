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
