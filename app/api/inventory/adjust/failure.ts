// What `stock_adjust()` says when it refuses, in the merchant's words.
//
// The database function checks the membership, the reason and the floor itself, and raises a code with the
// two numbers in it: `stock_below_zero: 19 -> -980`. The screen needs the numbers, not the code, so the
// message is built here — one place, tested, instead of a chain of `if (message.includes(...))` in the
// route.
export type AdjustFailure = { code: string; status: number; message: string };

/** The reasons the function accepts. The screen's older `adjust` is the function's `adjustment`. */
export const FUNCTION_REASON: Record<string, string> = {
  adjust: "adjustment",
  adjustment: "adjustment",
  restock: "restock",
  return: "return",
  correction: "correction",
  sale: "sale",
  oversold: "oversold",
  cancelled: "cancelled",
  returned: "returned",
};

export function functionReason(raw: string): string | null {
  return FUNCTION_REASON[raw] ?? null;
}

/** `stock_below_zero: 19 -> -980` → 19 and -980, or null when the text is something else. */
export function belowZeroNumbers(text: string): { old: number; next: number } | null {
  const match = /stock_below_zero:\s*(-?\d+)\s*->\s*(-?\d+)/.exec(text);
  if (!match) return null;
  const old = Number(match[1]);
  const next = Number(match[2]);
  if (!Number.isFinite(old) || !Number.isFinite(next)) return null;
  return { old, next };
}

/**
 * A refused adjustment, as the screen reads it. The raw text never reaches the merchant: it is a code and
 * a stack hint, and a sentence she can act on is the whole point of the check.
 */
export function adjustFailure(rawText: string): AdjustFailure {
  const text = rawText ?? "";
  const floor = belowZeroNumbers(text);
  if (floor) {
    return { code: "stock_below_zero", status: 409, message: `الستوك ${floor.old} ومش ممكن ينزل لـ${floor.next}.` };
  }
  if (text.includes("delta_required")) return { code: "delta_required", status: 400, message: "الفرق لازم يكون رقم مش صفر." };
  if (text.includes("reason_not_allowed")) return { code: "reason_not_allowed", status: 400, message: "السبب ده مش من الأسباب المسموحة في المخزون." };
  if (text.includes("product_not_found")) return { code: "product_not_found", status: 404, message: "المنتج مش موجود في المتجر ده." };
  if (text.includes("variant_not_found")) return { code: "variant_not_found", status: 404, message: "الاختيار ده مش موجود على المنتج." };
  if (text.includes("workspace_mismatch")) return { code: "workspace_mismatch", status: 404, message: "المنتج مش في نفس المتجر — التعديل ماتنفّذش." };
  if (text.includes("not_allowed")) return { code: "not_allowed", status: 403, message: "مش من حقك تعدّل ستوك المتجر ده." };
  return { code: "adjust_failed", status: 400, message: "التعديل ماتنفّذش — جرّبي تاني بعد شوية." };
}
