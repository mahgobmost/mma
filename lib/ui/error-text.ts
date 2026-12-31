// What a failed read says to the person looking at the screen.
// The database's own words go to the console; the page gets a sentence someone can act on.
import { readableDbError } from "@/lib/brand-brain/rules";

const ARABIC = /[\u0600-\u06FF]/;

const RULES: Array<[RegExp, string]> = [
  [
    /does not exist|undefined (table|column)|schema cache|no such table/i,
    "الشاشة دي محتاجة جزء لسه متظبّط على السيرفر — إحنا شغالين عليه.",
  ],
  [
    /invalid input syntax for type uuid|invalid uuid/i,
    "الرابط اللي فتحته فيه معرّف مش صح — ارجع للقايمة وافتح الصفحة منها.",
  ],
  [
    /row-level security|permission denied|not authorized|invalid api key|jwt expired|42501/i,
    "مش من حقك تشوف البيانات دي.",
  ],
  // The storefront link is `/s/<slug>` with no workspace in it, so a slug is unique across the whole
  // platform — and «الحاجة دي متسجّلة قبل كده» is useless when the thing that is taken is a link the
  // merchant must change. This rule sits above the general duplicate one for that reason.
  [
    /landing_pages_slug_global|landing_pages_slug/i,
    "الرابط ده محجوز لمتجر تاني — الروابط وحدة على كل المتاجر. جرّب كلمة تانية.",
  ],
  [/duplicate key|already exists|23505/i, "الحاجة دي متسجّلة قبل كده."],
  // An option that an order or the stock ledger already names is not deleted: the order would lose
  // which option was sold and the ledger its rows. The database refuses it (`0203`) and the sentence
  // says what to do instead.
  [/variant_in_use/i, "الخيار ده مستخدم في أوردر أو في حركة مخزون — عطّله بدل ما تمسحه. التعطيل بيخفيه من المتجر ومابيلمسش الأوردرات القديمة."],
  [
    /failed to fetch|networkerror|load failed|fetch failed|etimedout|enotfound|aborted|timeout/i,
    "النت قطع وإحنا بنقرا البيانات — جرّب تحديث الصفحة.",
  ],
  [
    /null value in column|violates .{0,20}constraint|value too long|out of range|23502/i,
    "البيانات اللي دخلتها مش مقبولة — راجع الخانات وجرّب تاني.",
  ],
];

/** The raw text behind a failed call, whichever shape it arrived in. */
function rawText(error: unknown): string {
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

/**
 * A sentence for the screen. Known app error codes and database failures become Arabic;
 * anything else falls back to `fallback`, and the raw text is logged for whoever debugs it.
 */
export function humanError(error: unknown, fallback = "حصلت مشكلة وإحنا بنقرا البيانات — جرّب تحديث الصفحة."): string {
  const raw = rawText(error);
  if (!raw) return fallback;
  if (ARABIC.test(raw)) return raw; // already written for a person
  if (typeof console !== "undefined") console.error("[read failed]", raw);
  const known = readableDbError(raw);
  if (known !== raw) return known;
  for (const [pattern, text] of RULES) if (pattern.test(raw)) return text;
  return fallback;
}

/** The same, for a write that did not land: a refusal to write, not a refusal to read. */
export function humanWriteError(error: unknown, fallback = "الحفظ مامشيش — جرّب تاني."): string {
  const raw = rawText(error);
  if (/row-level security|permission denied|not authorized|42501/i.test(raw)) return "مش من حقك تعمل التعديل ده.";
  if (/failed to fetch|networkerror|load failed|fetch failed|timeout/i.test(raw)) return "النت قطع والحفظ مامشى — جرّب تاني.";
  return humanError(error, fallback);
}
