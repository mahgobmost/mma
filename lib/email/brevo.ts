// إرسال الإيميل عن طريق بريفو، بمفتاح من البيئة بالاسم.
//
// المفتاح مايتكتبش في الكود ولا في قاعدة البيانات: بيتقرا من `BREVO_API_KEY`. لو مش موجود، الإرسال بيرجع
// سبب مكتوب (`brevo_key_missing`) بدل ما يعدّي كإنه نجح — رسالة اتقالت اتبعتت وهي مابعتتش أسوأ من رسالة
// مابعتتش.
//
// المرسل من `BREVO_SENDER_EMAIL` و`BREVO_SENDER_NAME`، ولازم يكون موثّق في بريفو، وإلا بريفو بيرفض بنفسه.

export type SendResult = { ok: true; messageId: string | null } | { ok: false; reason: string };

export type Mail = { to: string; toName?: string | null; subject: string; text: string };

const ENDPOINT = "https://api.brevo.com/v3/smtp/email";

export function emailConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean((env.BREVO_API_KEY ?? "").trim() && (env.BREVO_SENDER_EMAIL ?? "").trim());
}

export async function sendEmail(mail: Mail, env: Record<string, string | undefined> = process.env): Promise<SendResult> {
  const key = (env.BREVO_API_KEY ?? "").trim();
  const senderEmail = (env.BREVO_SENDER_EMAIL ?? "").trim();
  const senderName = (env.BREVO_SENDER_NAME ?? "").trim() || "المتجر";
  if (!key) return { ok: false, reason: "brevo_key_missing" };
  if (!senderEmail) return { ok: false, reason: "brevo_sender_missing" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail.to.trim())) return { ok: false, reason: "bad_recipient" };

  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [{ email: mail.to.trim(), ...(mail.toName?.trim() ? { name: mail.toName.trim() } : {}) }],
        subject: mail.subject,
        textContent: mail.text,
      }),
    });
    if (!response.ok) {
      const detail = (await response.json().catch(() => ({}))) as { message?: string; code?: string };
      return { ok: false, reason: `brevo_${response.status}${detail.code ? `:${detail.code}` : ""}` };
    }
    const body = (await response.json().catch(() => ({}))) as { messageId?: string };
    return { ok: true, messageId: body.messageId ?? null };
  } catch (failure) {
    return { ok: false, reason: failure instanceof Error ? `network:${failure.message}` : "network" };
  }
}
