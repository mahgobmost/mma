// What the desk can say about a customer: this order is junk, and this number is not to be served.
//
// Both are flags. Neither cancels an order, deletes one, refuses a new one, or moves a status — the
// owner asked for a mark, not an action, and a screen that quietly killed an order would be the worst
// kind of wrong on a COD desk. So the words, the comparison between two spellings of a number, and
// the badge each flag wears live here, where the order screen and the orders table both read them.

export type BlockAction = "block" | "unblock" | "spam" | "unspam";

/** The label on the button that offers the action, in the reference's own words. */
export const ACTION_LABEL: Record<BlockAction, string> = {
  block: "حظر رقم العميل",
  unblock: "فك حظر الرقم",
  spam: "الإبلاغ إنه سبام",
  unspam: "إلغاء الإبلاغ",
};

export const SPAM_LABEL = "سبام";
export const BLOCKED_LABEL = "محظور";

/**
 * Two spellings of one number are one number. The last ten digits survive `0100…`, `+20100…` and
 * `20100…` alike; punctuation and spaces are dropped first. Mirrors `normalized_phone` in the
 * database, so the screen and the blocklist cannot disagree about who is blocked.
 */
export function normalizePhone(raw: string | null | undefined): string {
  const digits = (raw ?? "").replace(/[^0-9]/g, "");
  return digits.slice(-10);
}

/**
 * A number the courier can actually call: eleven digits starting with 01, which is every Egyptian
 * mobile. The form used to accept anything typed twice — «abcdefghij» matched itself, went through, and
 * the shop collected an order nobody could deliver.
 */
export function isValidMobile(raw: string | null | undefined): boolean {
  const digits = (raw ?? "").replace(/[^0-9]/g, "");
  return /^01[0-9]{9}$/.test(digits);
}

export const MOBILE_HINT = "اكتبي رقم موبايل صح (١١ رقم يبدأ بـ01).";

export type CustomerFlags = { blocked: boolean; spam: boolean };

export type FlagBadge = { key: "blocked" | "spam"; label: string; tone: string; background: string };

/**
 * The badges an order wears, in the order they are read: a blocked number first, because it is about
 * the customer, then a spam report, because it is about this order.
 */
export function badgesOf(flags: CustomerFlags): FlagBadge[] {
  const out: FlagBadge[] = [];
  if (flags.blocked) out.push({ key: "blocked", label: BLOCKED_LABEL, tone: "#BD1F13", background: "rgba(189, 31, 19, 0.1)" });
  if (flags.spam) out.push({ key: "spam", label: SPAM_LABEL, tone: "#A57100", background: "rgba(165, 113, 0, 0.1)" });
  return out;
}

/** Which action the two buttons offer right now, given what is already true. */
export function actionsFor(flags: CustomerFlags): { spam: BlockAction; block: BlockAction } {
  return {
    spam: flags.spam ? "unspam" : "spam",
    block: flags.blocked ? "unblock" : "block",
  };
}

/** What the banner under the customer card says, or nothing when the number is not blocked. */
export function blockedNotice(flags: CustomerFlags): string {
  if (!flags.blocked) return "";
  // 0302: الحظر بقى بيمنع الأوردر الجديد فعلًا في القاعدة (trigger على landing_orders)، مش علامة على الشاشة بس.
  return "الرقم ده محظور في المتجر — أي أوردر جديد من الرقم ده مابيتقبلش، وصاحبه بيشوف رسالة إن الأوردر ماتقبلش. الأوردر الحالي زي ما هو، ومفيش حاجة اتلغت.";
}
