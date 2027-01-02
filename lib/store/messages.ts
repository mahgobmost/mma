// رسالة العميل من المتجر: اللي بيتقبل واللي بيترفض، والجملة اللي الزائر بيقراها.
//
// The rule is the same one the order form follows: a visitor who typed something is answered in a
// sentence that says what to fix, and a message that cannot be answered (no way to reach them) is
// refused at the door instead of landing in a screen nobody can act on.
import { isEgyptMobile } from "@/lib/orders/phone";

export type MessageInput = { name?: unknown; phone?: unknown; body?: unknown };

export type MessageProblem = { code: string; message: string } | null;

export const MESSAGE_MAX = 2000;

export function messageProblem(input: MessageInput): MessageProblem {
  const name = String(input.name ?? "").trim();
  const phone = String(input.phone ?? "").trim();
  const body = String(input.body ?? "").trim();
  if (name.length < 2) return { code: "missing_name", message: "اكتب اسمك (حرفين على الأقل) عشان المتجر يعرف يرد عليك." };
  if (!body) return { code: "empty_message", message: "الرسالة فاضية — اكتب اللي محتاجه." };
  if (body.length > MESSAGE_MAX) return { code: "message_too_long", message: `الرسالة طويلة — ${MESSAGE_MAX} حرف أقصى.` };
  // رسالة فيها وسم HTML بتترفض: اللي بيتخزن نص، واللي بيترسم بيتعمله escape.
  if (/<[a-zA-Z/!]/.test(body) || /<[a-zA-Z/!]/.test(name)) return { code: "html_not_allowed", message: "الرسالة بتتقبل نص عادي بس — شيل أي كود أو وسوم." };
  // The phone is optional (the shop may answer by email or the customer may walk in), but if it is
  // there it must be a number the shop can dial: a half-typed number is a message with no reply.
  if (phone && !isEgyptMobile(phone)) return { code: "bad_phone", message: "رقم الموبايل مش مظبوط — 11 رقم يبدأ بـ01، أو سيبه فاضي." };
  return null;
}

/** «وصلت رسالتك — المتجر هيرد عليك» — the sentence the form shows, said once, in the shop's voice. */
export const MESSAGE_SENT = "وصلت رسالتك للمتجر — هيرد عليك على الرقم اللي كتبته.";
