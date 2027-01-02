// قواعد الـwebhook اللي بتتقرا من غير قاعدة: الحدث اللي بنبعته، وشكل العنوان المسموح، وشكل السر.
//
// الفصل مقصود: القاعدة بتحمي الصفوف (RLS + قيود)، والملف ده بيحمي الشكل اللي بيخرج للتاجر —
// وكل قاعدة هنا ليها تست بيقيسها من غير شبكة.

export const WEBHOOK_EVENTS = ["landing.order.created", "test.ping"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const SECRET_PREFIX = "whsec_";

/** الأحداث اللي التاجر يقدر يشترك فيها من الشاشة (اختبار مش حدث بيتشترك فيه). */
export const SUBSCRIBABLE_EVENTS: WebhookEvent[] = ["landing.order.created"];

export type UrlVerdict = { ok: true } | { ok: false; reason: string; message: string };

/**
 * عنوان الـendpoint: https بس، بلا يوزر/باسورد في العنوان، ومش شبكة داخلية.
 *
 * الـSSRF هنا مش نظري: العامل بيبعت من داخل الشبكة، وعنوان زي `https://10.0.0.5/hook` بيخلّي
 * الخدمة تكلّم نفسها. نفس الرفض موجود في القاعدة كـcheck، والاتنين مقصودين.
 */
export function endpointVerdict(raw: string): UrlVerdict {
  const value = (raw ?? "").trim();
  if (!value) return { ok: false, reason: "url_missing", message: "محتاج عنوان الـendpoint." };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, reason: "url_invalid", message: "العنوان مش عنوان ويب صحيح." };
  }
  if (url.protocol !== "https:") return { ok: false, reason: "url_not_https", message: "لازم https — الـhttp بيبعت الجسم مكشوف." };
  if (url.username || url.password) return { ok: false, reason: "url_has_credentials", message: "شيل اليوزر والباسورد من العنوان." };
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    return { ok: false, reason: "url_internal", message: "العنوان ده جوّه الشبكة — مش مسموح." };
  }
  if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
    return { ok: false, reason: "url_private", message: "العنوان ده شبكة داخلية — مش مسموح." };
  }
  if (host === "169.254.169.254" || host === "::1" || /^f[cd][0-9a-f]{2}:/.test(host)) {
    return { ok: false, reason: "url_private", message: "العنوان ده شبكة داخلية — مش مسموح." };
  }
  return { ok: true };
}

/** الأحداث المطلوبة: المعروفة بس، ومفيش تكرار، ومش فاضية. */
export function eventsVerdict(raw: unknown): { ok: true; events: WebhookEvent[] } | { ok: false; message: string } {
  const asked = Array.isArray(raw) ? raw : [];
  const events = [...new Set(asked.map((value) => String(value).trim()))].filter((value): value is WebhookEvent =>
    (SUBSCRIBABLE_EVENTS as string[]).includes(value),
  );
  if (!events.length) {
    return { ok: false, message: "اختار حدث واحد على الأقل — الحدث المتاح دلوقتي: أوردر جديد." };
  }
  return { ok: true, events };
}

/** السر اللي بنولّده: `whsec_` وبعده ٦٤ حرف hex. الشكل ده بيميّز السر لو ظهر في لوج. */
export function secretLooksValid(secret: string): boolean {
  return /^whsec_[0-9a-f]{64}$/.test(secret ?? "");
}

/** اللي الشاشة بتعرضه بعد الإنشاء: أول ١٢ حرف وبس — الباقي مايترجعش تاني. */
export function secretHint(secret: string): string {
  return secretLooksValid(secret) ? `${secret.slice(0, SECRET_PREFIX.length + 8)}…` : "…";
}

/**
 * جسم الحدث اللي بيتوقّع. `event_id` حتمي (`order:<id>`) عشان المستقبِل يرمي المكرر بنفسه،
 * حتى لو سجّلنا نفس الحدث مرتين من طريقين.
 */
export function eventBody(event: WebhookEvent, eventId: string, data: unknown): string {
  return JSON.stringify({ event, event_id: eventId, data });
}
