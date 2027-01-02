// الاسترداد: المتبقي القابل للرد، والرفض بجملته، والحالة بعد الرد.
//
// The rule the merchant sees is the rule the database enforces: a refund can never take the total past
// what the customer actually paid. The screen asks this before it shows the button, and the function in
// `0428` asks it again inside the transaction — a screen is not a lock.
export type RefundState = {
  /** What the customer actually paid: the courier's collection, or the total when it is marked paid.
   *  `null` = مش معروف (الأوردر مش متحصّل ومش متسجل مدفوع) — مش صفر. */
  paid: number | null;
  /** Sum of the refunds already recorded on this order. */
  refunded: number;
  /** What can still be refunded. Never negative; `null` لما المدفوع نفسه مش معروف. */
  remaining: number | null;
};

export const REFUND_METHODS = ["cash", "transfer", "wallet", "other"] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

export const METHOD_LABEL: Record<RefundMethod, string> = {
  cash: "نقدي",
  transfer: "تحويل",
  wallet: "رصيد",
  other: "طريقة تانية",
};

export function toMinor(amount: number): number {
  return Math.round((Number.isFinite(amount) ? amount : 0) * 100);
}
export function fromMinor(minor: number): number {
  return Math.round(minor) / 100;
}

/** The three numbers the screen shows before anything is pressed. */
export function refundState(input: { total: number | null; codCollected: number | null; paidAt: string | null; refundedTotal: number | null }): RefundState {
  // المحصّل بيتقري كرقم أو يفضل مجهول: تحويل الغائب لصفر بيقول «اتحصّل صفر» بدل «مش عارفين»،
  // والمحصّل صفر معناها «مفيش فلوس تترد» — جملة مختلفة تمامًا.
  const collected = typeof input.codCollected === "number" ? input.codCollected : null;
  let paid: number | null;
  if (collected !== null && collected > 0) paid = collected;
  else if (input.paidAt) paid = typeof input.total === "number" ? input.total : null;
  else paid = 0;
  // صفر-مقصود: العمود `refunded_total` في القاعدة `not null default 0` — غيابه يعني صفر استرداد مسجّل.
  const refunded = typeof input.refundedTotal === "number" ? input.refundedTotal : 0;
  const remaining = paid === null ? null : Math.max(0, fromMinor(toMinor(paid) - toMinor(refunded)));
  return { paid: paid === null ? null : fromMinor(toMinor(paid)), refunded: fromMinor(toMinor(refunded)), remaining };
}

export type RefundProblem = { code: string; message: string } | null;

export function refundProblem(input: { amount: unknown; reason: unknown; method: unknown; state: RefundState }): RefundProblem {
  const amount = Number(input.amount);
  const reason = String(input.reason ?? "").trim();
  const method = String(input.method ?? "").trim();
  // مجهول ≠ صفر: لو مش عارفين المحصّل، الشاشة مابتمنعش — الدالة في القاعدة هي اللي ترفض أو تقبل.
  if (input.state.paid === null) return null;
  if (input.state.paid <= 0) return { code: "not_collected", message: "الأوردر ده لسه ماتحصّلش — مفيش فلوس تترد." };
  if (!Number.isFinite(amount) || amount <= 0) return { code: "bad_amount", message: "اكتب مبلغ أكبر من صفر." };
  if (input.state.remaining !== null && toMinor(amount) > toMinor(input.state.remaining)) {
    return { code: "over_refund", message: `المتبقي القابل للاسترداد ${input.state.remaining} ج.م — المبلغ أكبر من كده.` };
  }
  if (reason.length < 3) return { code: "missing_reason", message: "اكتب سبب الاسترداد — ده اللي هيفسّر الرقم بعدين." };
  if (!REFUND_METHODS.includes(method as RefundMethod)) return { code: "missing_method", message: "اختار طريقة الاسترداد (نقدي · تحويل · رصيد)." };
  return null;
}

/** What the order's money state says after this refund. */
export function refundStatusAfter(state: RefundState, amount: number): "refunded" | "paid" {
  if (state.paid === null) return "paid";
  return toMinor(state.refunded) + toMinor(amount) >= toMinor(state.paid) ? "refunded" : "paid";
}
