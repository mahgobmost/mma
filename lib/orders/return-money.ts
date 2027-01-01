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
