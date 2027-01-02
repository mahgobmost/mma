// «ابعت تأكيد الأوردر» — من تفاصيل الأوردر، بضغطة.
//
// الطلب بيقرا الأوردر بتوكن المستخدم (فالـRLS هي اللي بتقرر إذا كان من حقه)، وبيبعت بمفتاح بريفو من البيئة،
// وبيسجل المحاولة في `order_emails` بحالتها. لو الإرسال فشل، الرد بيقول السبب ومن غير ما يعدّي كإنه نجح.
//
// العنوان: اللي في الطلب لو موجود، أو اللي التاجر كتبه دلوقتي (أوردر جاله بالتليفون). العنوان بيتحفظ على
// الأوردر بعد أول إرسال ناجح، فالمرة الجاية مش محتاج يكتبه تاني.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { sendEmail } from "../../../../lib/email/brevo";
import { orderConfirmationEmail } from "../../../../lib/email/order-confirmation";
import { readStoreOptions } from "../../../../lib/store/store-options";
import { humanError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, message: "السيرفر مش متظبّط." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, message: "محتاج تسجيل دخول." }, { status: 401 });

  let body: { orderId?: string; email?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, message: "الجسم مش JSON." }, { status: 400 });
  }

  const orderId = String(body.orderId ?? "").trim();
  if (!orderId) return NextResponse.json({ ok: false, message: "محتاج رقم الأوردر." }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const read = await sb
    .from("landing_orders")
    .select("id,workspace_id,order_no,name,phone,bundle,total,shipping,discount,coupon_code,governorate,email,source,landing_id")
    .eq("id", orderId)
    .maybeSingle();
  if (read.error) return NextResponse.json({ ok: false, message: humanError(read.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  const order = read.data as
    | {
        id: string;
        workspace_id: string | null;
        order_no: number | null;
        name: string | null;
        phone: string | null;
        bundle: string | null;
        total: number | null;
        shipping: number | null;
        discount: number | null;
        coupon_code: string | null;
        governorate: string | null;
        email: string | null;
        source: string | null;
        landing_id: string | null;
      }
    | null;
  if (!order) return NextResponse.json({ ok: false, message: "الأوردر مش موجود أو مش من حقك." }, { status: 404 });
  if (!order.workspace_id) return NextResponse.json({ ok: false, message: "الأوردر ده مش مربوط بمساحة عمل." }, { status: 400 });

  // إيميل تأكيد الأوردر بيتبعت باسم المتجر وبيتسجل في سجله: ده تعديل على المتجر، مش قراية.
  const orderWorkspace = String((order as { workspace_id?: string | null }).workspace_id ?? "");
  if (orderWorkspace) {
    const allowed = await requireEditor(request, orderWorkspace);
    if (!allowed.ok) return allowed.response;
  }

  const typed = String(body.email ?? "").trim();
  if (typed && !EMAIL.test(typed)) return NextResponse.json({ ok: false, message: "الإيميل ده مش صحيح." }, { status: 400 });
  const to = typed || (order.email ?? "").trim();
  if (!to) return NextResponse.json({ ok: false, message: "مفيش إيميل على الأوردر — اكتب إيميل العميل الأول." }, { status: 400 });

  // The shop's name, so the customer reads who is writing to them and not a product name.
  const storeName = order.source?.trim() ? order.source.trim() : "المتجر";
  // The shop's currency, from the page the order came from — the same read the order screen makes for
  // the delivery promise. A page that never chose one leaves the pound, which is the shopfront's rule.
  const page = order.landing_id
    ? await sb.from("landing_pages").select("body").eq("id", order.landing_id).maybeSingle()
    : await sb
        .from("landing_pages")
        .select("body")
        .eq("workspace_id", order.workspace_id)
        .eq("body->>slug", order.source ?? "")
        .limit(1)
        .maybeSingle();
  const currency = readStoreOptions((page.data as { body?: { options?: unknown } } | null)?.body?.options).currency;

  const mail = orderConfirmationEmail({
    orderNo: order.order_no,
    name: order.name,
    bundle: order.bundle,
    total: order.total,
    shipping: order.shipping,
    currency,
    discount: order.discount,
    couponCode: order.coupon_code,
    governorate: order.governorate,
    storeName,
  });

  const sent = await sendEmail({ to, toName: order.name, subject: mail.subject, text: mail.text });

  // The send log is read back, not assumed: an insert a policy refuses comes back with no error and no
  // row, and the merchant would be told «اتبعت» for a message with no record behind it.
  const logged = await sb
    .from("order_emails")
    .insert({
      workspace_id: order.workspace_id,
      order_id: order.id,
      to_email: to,
      subject: mail.subject,
      status: sent.ok ? "sent" : "failed",
      provider: "brevo",
      provider_id: sent.ok ? sent.messageId : null,
      error: sent.ok ? null : sent.reason,
    })
    .select("id");
  const logWritten = !logged.error && ((logged.data ?? []) as unknown[]).length > 0;
  if (!logWritten) {
    console.error("confirm-email: send log not written", logged.error?.message ?? "no row returned", { order: order.id, sent: sent.ok });
  }

  if (!sent.ok) {
    const message =
      sent.reason === "brevo_key_missing"
        ? "مفتاح بريفو مش متظبّط على السيرفر — الإيميل مابعتش."
        : sent.reason === "brevo_sender_missing"
          ? "إيميل المرسل مش متظبّط — الإيميل مابعتش."
          : sent.reason === "bad_recipient"
            ? "الإيميل ده مش صحيح."
            : `بريفو رفض الإرسال (${sent.reason}).`;
    return NextResponse.json({ ok: false, reason: sent.reason, message }, { status: 400 });
  }

  // Saving the address the merchant typed is a second write with its own permission, and it is checked
  // too: a refused update answers with no rows, and the next send would go to the old address.
  let savedEmail = true;
  if (typed && typed !== (order.email ?? "").trim()) {
    const saved = await sb.from("landing_orders").update({ email: typed }).eq("id", order.id).select("id");
    savedEmail = !saved.error && ((saved.data ?? []) as unknown[]).length > 0;
    if (!savedEmail) {
      console.error("confirm-email: customer email not saved", saved.error?.message ?? "no row returned", { order: order.id });
    }
  }

  return NextResponse.json({
    ok: true,
    to,
    messageId: sent.messageId,
    // Two things happened besides the send, and each is reported as it went. «تم» alone hides both.
    logged: logWritten,
    savedEmail,
    ...(logWritten ? {} : { logNote: "الإيميل اتبعت، بس سجل الإرسال ماتكتبش." }),
    ...(savedEmail ? {} : { emailNote: "الإيميل اتبعت، بس عنوان العميل ماتسجّلش على الأوردر." }),
  });
}
