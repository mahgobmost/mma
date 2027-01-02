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
  // An expired session is not a permission: the merchant is signed out, and «مش من حقك» would send her to
  // ask for access she already has. It sits above the policy rule for that reason.
  [
    /jwt expired|invalid jwt|jwt malformed|PGRST301|token is expired|refresh_token_not_found|session_not_found/i,
    "الجلسة خلصت — سجّلي دخول تاني وهتكمّل من نفس المكان.",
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
  // مهلة القاعدة (`57014`): الاستعلام كبير على الوقت المسموح. «النت قطع» كانت بتتبعت هنا، فالتاجر
  // بيدور في الشبكة والسبب إن القراية نفسها طويلة — والعلاج تضييق الفترة أو تسريع الاستعلام، مش تحديث.
  [
    /57014|canceling statement|statement timeout|query canceled/i,
    "القراية دي خدت وقت أطول من المسموح — ضيّق الفترة أو الفلاتر وجرّب تاني.",
  ],
  [
    /failed to fetch|networkerror|load failed|fetch failed|etimedout|enotfound|aborted|timeout/i,
    "النت قطع وإحنا بنقرا البيانات — جرّب تحديث الصفحة.",
  ],
  [
    // Last resort, and it names the column when the database did: the generic sentence is for a refusal
    // that carries nothing at all, not for every constraint the app has.
    /null value in column|violates .{0,20}constraint|value too long|out of range|23502/i,
    "البيانات اللي دخلتها مش مقبولة — راجع الخانات وجرّب تاني.",
  ],
];

// The database refuses a value and the screen says «راجع الخانات» — ten boxes, and the person has to
// guess which one. The message already carries the column (`column "price"`), the constraint it broke
// (`violates check constraint "products_price_check"`) and the length it exceeded; reading them is the
// difference between a sentence someone can act on and a sentence that sends her hunting.
const FIELD_LABELS: Record<string, string> = {
  price: "السعر",
  sale_price: "سعر التخفيض",
  displayed_price: "السعر المعروض",
  cost: "التكلفة",
  name: "الاسم",
  title: "العنوان",
  description: "الوصف",
  stock: "الكمية",
  low_stock_at: "حد التنبيه",
  quantity: "الكمية",
  unit_price: "سعر الوحدة",
  unit_cost: "تكلفة الوحدة",
  shipping: "الشحن",
  total: "الإجمالي",
  discount: "الخصم",
  amount: "المبلغ",
  phone: "الموبايل",
  email: "الإيميل",
  governorate: "المحافظة",
  address: "العنوان",
  slug: "اللينك",
  currency: "العملة",
  code: "الكود",
  label: "الاسم",
};

/** The Arabic name of a column, or the column itself when nobody wrote one for it yet. */
function fieldLabel(column: string): string {
  return FIELD_LABELS[column] ?? column;
}

/**
 * The database's refusal, in a sentence that names the box and the reason. Returns null when the text
 * carries neither, so the caller can fall back to its own wording rather than to a half-sentence.
 */
export function constraintSentence(raw: string): string | null {
  const column = raw.match(/column "([a-z0-9_]+)"/i)?.[1] ?? null;
  const constraint = raw.match(/violates check constraint "([a-z0-9_]+)"/i)?.[1] ?? null;
  if (/null value in column/i.test(raw) && column) {
    return `خانة «${fieldLabel(column)}» مطلوبة ومكانتش متمليّة.`;
  }
  const tooLong = raw.match(/value too long for type character varying\((\d+)\)/i);
  if (tooLong) {
    return `النص في${column ? ` «${fieldLabel(column)}»` : " خانة"} أطول من المسموح (${tooLong[1]} حرف) — قصّره وجرّب تاني.`;
  }
  // A foreign key refusal is the one the merchant's screen cannot guess: the row it points at is not
  // there (a shop that was removed under her, a product written into someone else's workspace). Saying
  // «راجع الخانات» over it sends her to edit a value that is already right.
  const fk = raw.match(/violates foreign key constraint "([a-z0-9_]+)"/i)?.[1] ?? null;
  if (fk) {
    return `مش قادرين نربط السجل بحاجة مش موجودة${column ? ` (الخانة «${fieldLabel(column)}»)` : ""} — الحاجة اللي بيتعلق بيها اتشالت أو مش من حقك. (${fk})`;
  }
  if (/violates check constraint/i.test(raw) && column) {
    // The constraint name is the closest thing to a reason the database gives: it names the box it is
    // about (`products_price_check`), and the column beside it says which one the person must fix.
    return `القيمة في «${fieldLabel(column)}» مرفوضة — لازم تكون في المدى المسموح${constraint ? ` (${constraint})` : ""}.`;
  }
  if (/violates check constraint/i.test(raw) && constraint) {
    return `قيمة مرفوضة في أحد الحقول — القاعدة اللي اترفضت: ${constraint}.`;
  }
  if (/out of range/i.test(raw) && column) {
    return `الرقم في «${fieldLabel(column)}» أكبر من المسموح.`;
  }
  if (/invalid input syntax/i.test(raw) && column) {
    return `القيمة في «${fieldLabel(column)}» مش بالشكل المطلوب.`;
  }
  return null;
}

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
  // The browser's own words for «the request never reached the server». They are English, they are technical,
  // and they reached a merchant's screen as «Failed to fetch». The raw text stays in the log above; the person
  // gets a sentence about the network, which is what happened.
  // مهلة القاعدة أولًا: نصها فيه كلمة `timeout`، فقاعدة الشبكة كانت بتخطفها وتقول «النت قطع».
  if (/57014|canceling statement|statement timeout|query canceled/i.test(raw)) {
    return "القراية دي خدت وقت أطول من المسموح — ضيّق الفترة أو الفلاتر وجرّب تاني.";
  }
  if (/failed to fetch|networkerror|network error|load failed|fetch failed|err_internet|timeout|aborted/i.test(raw)) {
    return "النت قطع والطلب مامشى — اتأكد من الاتصال وجرّب تاني. اللي كتبته لسه على الشاشة.";
  }
  const known = readableDbError(raw);
  if (known !== raw) return known;
  const constraint = constraintSentence(raw);
  if (constraint) return constraint;
  for (const [pattern, text] of RULES) if (pattern.test(raw)) return text;
  return fallback;
}

/**
 * The same, for a write that did not land: a refusal to write, not a refusal to read.
 *
 * It used to fall through to `humanError`, and `humanError` carries the read rules — «مش عارفين نقرا
 * الصفحة، جرّب تحديث الصفحة». A failed **save** then told the merchant to refresh, which throws away what
 * she typed, and named a read she never asked for. Three screens said «قراية الصفحة/الخيارات فشلت» over a
 * write that never landed.
 *
 * So a write is answered from its own vocabulary: a permission, a dead connection, a constraint it broke,
 * and otherwise «الحفظ مامشيش». None of these ask her to refresh.
 */
export function humanWriteError(error: unknown, fallback = "الحفظ مامشيش — جرّب تاني."): string {
  const raw = rawText(error);
  if (!raw) return fallback;
  // A sentence we wrote ourselves is already right: the route's Arabic refusal, or a caller's own words.
  if (ARABIC.test(raw)) return raw;
  if (typeof console !== "undefined") console.error("[write failed]", raw);
  // نص الكتابة بيقول العملية اللي اترفضت وصلاحية اللي بيعملها — «مش من حقك تشوف البيانات دي» على
  // محاولة إضافة كوبون بتقول للمشاهد إنه مش شايف، وهو شايف؛ اللي اترفض إنه **يعدّل**.
  if (/row-level security|permission denied|not authorized|invalid api key|42501/i.test(raw)) return "مش من حقك تعدّل — صلاحيتك قراءة بس.";
  if (/jwt expired|invalid jwt|PGRST301|token is expired|refresh_token_not_found|session_not_found/i.test(raw)) {
    return "الجلسة خلصت — سجّل دخول تاني، واللي كتبته لسه على الشاشة.";
  }
  if (/failed to fetch|networkerror|network error|load failed|fetch failed|err_internet|timeout|aborted/i.test(raw)) {
    return "النت قطع والحفظ مامشى — جرّب تاني. اللي كتبته لسه على الشاشة.";
  }
  const known = readableDbError(raw);
  if (known !== raw) return known;
  const constraint = constraintSentence(raw);
  if (constraint) return constraint;
  return fallback;
}

/**
 * The colour of a one-line note, read from the sentence itself.
 *
 * Screens were deciding this by hand — `note.startsWith("ات")` meant «saved», and everything else fell to
 * the information colour, so «الحفظ فشل: …» printed in the same blue as «اتحفظ». A failure in the tip
 * colour is a failure the merchant scrolls past. One function answers it for every screen, and the rule is
 * the words we actually write: a failure word makes it red, a done word makes it green, the rest is a note.
 */
export type NoteTone = "error" | "success" | "warning" | "info";

// Words that only appear in a sentence about something that did not happen. Kept to what this codebase
// writes, because a broad pattern would paint a success green sentence red.
const FAILED = /فشل|مامشى|مامشيش|مامشيت|ماتحفظش|مااتحفظتش|ماتحفظتش|ماتأرشفش|ماترجّعش|ماتعملش|ماتطبقش|مش من حقك|مش موجود|مقدرناش|مرفوض|النت قطع|مش رقم|مش صح|لسه محتاج|ناقص/;
const DONE = /^(ات|تم|الحفظ تمام|خلاص)/;

/**
 * The title, said once.
 *
 * A banner carries a title and a body. When the body opens with the same words — «الحفظ ماحصلش» over
 * «الحفظ ماحصلش: الشبكة قطعت» — the screen says it twice and the sentence reads like a stutter. The
 * title keeps the headline, the body keeps the cause and what to do about it.
 */
export function withoutRepeatedTitle(title: string | undefined, body: string): string {
  const headline = String(title ?? "").trim();
  const text = body.trim();
  if (!headline || !text) return text;
  if (!text.startsWith(headline)) return text;
  const rest = text.slice(headline.length).replace(/^[\s—:،.·-]+/, "").trim();
  return rest || text;
}

export function noteTone(text: string): NoteTone {
  if (FAILED.test(text)) return "error";
  if (DONE.test(text)) return "success";
  return "info";
}

/**
 * The database's refusal as the screen can act on it: the sentence, and the facts behind it (`code`,
 * `constraint`, `column`) so the handler can put them in the answer instead of hiding them behind one
 * generic line. A refusal with nothing behind it still returns the sentence.
 */
export type DbRefusal = {
  message: string;
  code: string | null;
  details: string | null;
  hint: string | null;
  constraint: string | null;
  column: string | null;
};

export function dbRefusal(error: unknown, fallback = "الحفظ مامشيش — جرّب تاني."): DbRefusal {
  const raw = rawText(error);
  const shape = (error ?? {}) as { code?: unknown; details?: unknown; hint?: unknown };
  return {
    message: humanWriteError(error, fallback),
    code: typeof shape.code === "string" ? shape.code : null,
    details: typeof shape.details === "string" ? shape.details : null,
    hint: typeof shape.hint === "string" ? shape.hint : null,
    constraint: raw.match(/constraint "([a-z0-9_]+)"/i)?.[1] ?? null,
    column: raw.match(/column "([a-z0-9_]+)"/i)?.[1] ?? null,
  };
}
