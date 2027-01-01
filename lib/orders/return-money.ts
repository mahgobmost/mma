// أوردر رجع: الفلوس اللي دخلت منه بقت مستحقة الرجوع، والصف مابيفضلش «مدفوع».
//
// العطل المقيس: رجّعت أوردر متسلّم ومدفوع (`cod_collected=414`) → الحالة بقت `returned`، و
// `payment_status` فضل `paid` والـ414 فضلت متسجلة. التقرير بيقرا `paid` = فلوس في الإيد، فالإيراد فضل
// محسوب على فلوس رجعت — والمستخدم مالوش أي إشارة إن فيه استرداد مستني.
export type ReturnStatus = "returned" | "returning" | "shipment_returned";

const RETURNED = new Set<string>(["returned", "returning", "shipment_returned"]);

/** الحالة المالية بعد إرجاع: مدفوع بيبقى «في انتظار الاسترداد»، ومفيش تغيير غير كده. */
export function paymentAfterReturn(nextStatus: string | null | undefined, payment: string | null | undefined): string | null {
  const status = String(nextStatus ?? "").trim();
  const current = String(payment ?? "").trim();
  if (!RETURNED.has(status)) return null;
  // المردود المسجّل فعلًا (`refunded`) بيفضل زي ما هو — الفلوس رجعت خلاص.
  if (current === "refunded" || current === "refund_pending") return null;
  if (current === "paid") return "refund_pending";
  return null;
}

/** هل الصف ده محتاج سؤال «رجّعت الفلوس؟» بعد الإرجاع؟ */
export function needsRefundQuestion(nextStatus: string | null | undefined, payment: string | null | undefined): boolean {
  return paymentAfterReturn(nextStatus, payment) !== null || (RETURNED.has(String(nextStatus ?? "").trim()) && String(payment ?? "").trim() === "paid");
}

// مرتجع **مفتوح** بمبلغ: البضاعة رجعت للمخزن والفلوس لسه في الإيد.
//
// العطل المقيس: الأوردر #2 عليه مرتجع `received` بمبلغ 260 (اتوافق عليه ووصل المخزن)، والكارت لسه
// «تم الدفع» ومفيش `refund_pending`. الحالة كانت بتتغيّر على مستوى **الأوردر** بس (`paymentAfterReturn`)،
// فأي حركة على المرتجع نفسه (approve/receive) مكانتش بتوصل للفلوس — والتاجر بيفتح الأوردر وبيقرا إنه مدفوع.
const OPEN_RETURN = new Set<string>(["approved", "received"]);

/** المبلغ زي ما هو رقم، أو `null` لما مفيش رقم مسجّل (نص فاضي مش صفر). */
function amountOf(value: number | string | null | undefined): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

/** مرتجع مفتوح (اتوافق عليه أو وصل) بمبلغ أكبر من صفر = فلوس مستحقة الرجوع. */
export function openReturnAsksForMoney(returnStatus: string | null | undefined, amount: number | string | null | undefined): boolean {
  if (!OPEN_RETURN.has(String(returnStatus ?? "").trim())) return false;
  const value = amountOf(amount);
  return value !== null && value > 0;
}

/**
 * الحالة المالية للأوردر محسوبة من مرتجعاته — قراية واحدة، مش تزامن بين مصدرين.
 *
 * `refund_pending` معناها «فلوس دخلت ومستنية ترجع»: بتيجي من مرتجع مفتوح بمبلغ، أو من حالة أوردر
 * مرتجع (`paymentAfterReturn`). فلما آخر مرتجع مفتوح يتقفل أو يتشال، الحالة بترجع `paid` — إلا لو
 * الأوردر نفسه لسه في حالة إرجاع، فساعتها `paymentAfterReturn` هي اللي بتحكم.
 */
export function paymentFromReturns(input: {
  status?: string | null;
  payment?: string | null;
  returns: Array<{ status?: string | null; amount?: number | string | null }>;
}): string | null {
  const current = String(input.payment ?? "").trim();
  // الفلوس رجعت خلاص: الحالة ملك التريجر اللي بيحسب المردود، مش السطر ده.
  if (current === "refunded") return null;
  const open = input.returns.some((row) => openReturnAsksForMoney(row.status, row.amount));
  if (open && current === "paid") return "refund_pending";
  if (!open && current === "refund_pending" && !RETURNED.has(String(input.status ?? "").trim())) return "paid";
  return null;
}
