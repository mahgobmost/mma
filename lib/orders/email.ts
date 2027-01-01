// إيميل الأوردر بقى للمحرر+ بس: بيتنقل لجدول `order_contacts`، والقراية بقت من دالة `order_email`.
//
// الشاشة كانت بتقرا العمود مباشرة — وده معناه إن أي عضو (حتى viewer) يشوف إيميل العميل. الدالة هي اللي
// بتقرر مين يشوف، والغياب مش خطأ: أوردر من غير إيميل (أو عضو مالوش حق) بيرجّع `null`، والكارت بيقول
// «مفيش إيميل» بدل ما الشاشة تقع.

type Answer = PromiseLike<{ data: unknown; error: { message: string } | null }>;
type Client = {
  rpc?: (name: string, args: Record<string, unknown>) => Answer;
  from?: (table: string) => {
    select: (columns: string) => { eq: (column: string, value: string) => { maybeSingle: () => Answer } };
  };
};

function textOf(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (value && typeof value === "object") {
    const email = (value as { email?: unknown }).email;
    if (typeof email === "string") return email.trim() || null;
  }
  return null;
}

/**
 * إيميل الأوردر، أو `null` — ومفيش رمية في أي حالة.
 *
 * `order_email` الأول. لو الدالة لسه ماجتش على الحي (أو مالقتهاش)، بنرجع للعمود القديم — والعمود
 * نفسه بيتشال بعد النقل، فحينها الرد بيبقى `null` من غير ما الشاشة ترمي.
 */
export async function orderEmail(sb: Client, orderId: string): Promise<string | null> {
  if (!orderId) return null;
  if (typeof sb.rpc === "function") {
    try {
      const call = await sb.rpc("order_email", { p_order: orderId });
      if (!call.error) return textOf(call.data);
      if (!/could not find the function|does not exist|schema cache/i.test(call.error.message)) return null;
    } catch {
      return null;
    }
  }
  if (typeof sb.from === "function") {
    try {
      const read = await sb.from("landing_orders").select("email").eq("id", orderId).maybeSingle();
      if (!read.error) return textOf(read.data);
    } catch {
      return null;
    }
  }
  return null;
}
