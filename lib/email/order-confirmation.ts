// رسالة تأكيد الأوردر: اللي العميل بيقراه بعد ما يطلب.
//
// الرسالة بتقول الحقيقة اللي الطلب مسجلها وبس: رقم الأوردر، البنود زي ما كتبها هو، الإجمالي، وطريقة الدفع.
// مفيش «هيوصل بكرة» لأن مفيش ميعاد مسجّل، ومفيش سعر مش موجود مكتوب كصفر — الحقل الناقص بيتشال من الرسالة،
// والرسالة بتفضل صحيحة.
//
// الرسالة نص عادي (مش HTML مركّب): أسهل في القراءة على الموبايل، وأقل حاجة تتكسر في أي بريد.
//
// الفلوس بعملة المتجر نفسها، من نفس الدالة اللي الشغل كله بيكتب بيها (`egp`): متجر بيبيع بالريال
// وكان بيتبعتله «جنيه» بيقرا رقم مش رقمه. والخصم بيتكتب بس لما الأوردر شايله في عموده، وبالكود اللي
// اتحسب بيه — الرقم اللي في «الإجمالي» لازم يبان إيه اللي وصله.
import { egp } from "../store/money";
import { DEFAULT_CURRENCY } from "../store/store-options";

export type ConfirmationOrder = {
  orderNo: number | null;
  name: string | null;
  bundle: string | null;
  total: number | null;
  shipping: number | null;
  /** The code the shop sells in. Missing means the shop never chose one, and the pound is the fallback. */
  currency?: string | null;
  /** What the code took off, read from the order's own column. Zero or missing writes no discount line. */
  discount?: number | null;
  couponCode?: string | null;
  governorate: string | null;
  storeName: string;
  supportPhone?: string | null;
};

export type ComposedEmail = { subject: string; text: string };

function money(value: number | null, currency: string): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  return egp(value, currency);
}

export function orderConfirmationEmail(order: ConfirmationOrder): ComposedEmail {
  const lines: string[] = [];
  const who = order.name?.trim();
  lines.push(who ? `أهلًا ${who}،` : "أهلًا،");
  lines.push("");
  lines.push(
    order.orderNo === null
      ? `طلبك في ${order.storeName} اتسجل.`
      : `طلبك في ${order.storeName} اتسجل — رقم الأوردر ${order.orderNo}.`,
  );
  lines.push("");

  if (order.bundle?.trim()) {
    lines.push("اللي طلبته:");
    lines.push(order.bundle.trim());
    lines.push("");
  }

  const currency = (order.currency ?? "").trim().toUpperCase() || DEFAULT_CURRENCY;
  const total = money(order.total, currency);
  const shipping = money(order.shipping, currency);
  const discount = order.discount !== null && order.discount !== undefined && order.discount > 0 ? money(order.discount, currency) : null;
  if (shipping !== null) lines.push(`الشحن: ${shipping}`);
  if (discount !== null) {
    const code = order.couponCode?.trim();
    lines.push(`الخصم${code ? ` (${code})` : ""}: -${discount}`);
  }
  if (total !== null) lines.push(`الإجمالي: ${total}`);
  if (total === null) lines.push("الإجمالي بيتأكد معاك قبل الشحن.");
  if (order.governorate?.trim()) lines.push(`التوصيل: ${order.governorate.trim()}`);
  lines.push("");
  lines.push("الدفع عند الاستلام. هنكلمك على رقمك اللي كتبته لو محتاجين نأكد أي حاجة.");
  if (order.supportPhone?.trim()) {
    lines.push("");
    lines.push(`لأي استفسار: ${order.supportPhone.trim()}`);
  }

  const subject =
    order.orderNo === null ? `تأكيد طلبك من ${order.storeName}` : `تأكيد طلبك رقم ${order.orderNo} — ${order.storeName}`;

  return { subject, text: lines.join("\n") };
}
