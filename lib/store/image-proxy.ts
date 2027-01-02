// صور المتجر بتتقدّم من عندنا، مش من أصل تاني.
//
// مقيس على الحي (٣٩٠px): صورة الهيرو بتوصل من التخزين بعد **٦٣٤ms** TTFB — نص ميزانية الـLCP لوحدها،
// وقبلها DNS وTLS لأصل تاني المتصفح بيدفعهم من الأول. المسار `/api/store/img` بيقرا نفس الملف من
// الحافة (edge cache) فبيرجّعه من أقرب نقطة للمتصفح، وبيشارك الأصل مع الصفحة نفسها.
//
// الحدود: **مش بروكسي مفتوح**. مسموح بأصل التخزين بتاعنا بس، وتحت مسار الملفات العامة بس — أي حاجة
// تانية بترجع 400. والمسار نفسه بيرد 302 على الأصل لو حصل أي فشل، فالصورة بتظهر على أي حال.
import { SUPABASE_URL } from "../config";

/** الملفات العامة في التخزين. ده اللي بيتقدّم؛ أي مسار تاني في نفس الأصل مش صورة متجر. */
export const MEDIA_PATH_PREFIX = "/storage/v1/object/public/";

/** المسار اللي الصفحة بتطلب منه الصورة. */
export const IMAGE_PROXY_PATH = "/api/store/img";

function storageHost(): string | null {
  try {
    return new URL(SUPABASE_URL).host;
  } catch {
    return null;
  }
}

/** الرابط ده صورة في تخزين المتجر؟ (المسار بيستخدمها قبل أي fetch) */
export function imageProxyAllows(raw: string): boolean {
  const host = storageHost();
  if (!host) return false;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return false;
    if (url.host !== host) return false;
    return url.pathname.startsWith(MEDIA_PATH_PREFIX);
  } catch {
    return false;
  }
}

/**
 * الرابط اللي الصفحة بتحطه في `img`: مسارنا لو الصورة في تخزيننا، والرابط زي ما هو لو مش في تخزيننا
 * (أصل تاني أو رابط نسبي) — لأن المسار بيرفض غير صور التخزين، والصورة المكسورة أسوأ من صورة بطيئة.
 */
export function proxiedImage(raw: string): string {
  if (!raw) return "";
  if (!imageProxyAllows(raw)) return raw;
  return `${IMAGE_PROXY_PATH}?u=${encodeURIComponent(raw)}`;
}
