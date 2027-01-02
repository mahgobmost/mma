// أي `endpoint` بيستحق نبعته؟
//
// العيب المقيس: الراوت كان بيخزّن `endpoint` زي ما جه، و`sendPush` بيعمل `fetch(endpoint)` بتوكن
// VAPID — يعني أي محرّر مساحة كان يقدر يسجّل `https://169.254.169.254/…` أو أي عنوان داخلي، وكل
// تنبيه يتحوّل لطلب من الخادم على شبكته الداخلية (SSRF). الفحص هنا مش تحسين: النطاقات اللي بتخدم
// Web Push معروفة ومحدودة، فأي نطاق تاني مش اشتراك متصفح.
const PUSH_HOSTS = [
  "fcm.googleapis.com", // Chrome / Edge / Android
  "android.googleapis.com", // أجهزة أندرويد القديمة
  "updates.push.services.mozilla.com", // Firefox
  "push.services.mozilla.com",
  "wns.windows.com", // Edge على ويندوز
  "notify.windows.com",
  "web.push.apple.com", // Safari
];

/** نطاق فرعي مسموح: النطاق نفسه أو أي حاجة تحته بنقطة. */
function allowedHost(host: string): boolean {
  const name = host.toLowerCase();
  return PUSH_HOSTS.some((allowed) => name === allowed || name.endsWith(`.${allowed}`));
}

/** عنوان IP حرفي (IPv4 أو IPv6) — مرفوض دايمًا، حتى لو في نطاق مسموح. */
function literalIp(host: string): boolean {
  const name = host.replace(/^\[|\]$/g, "");
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(name) || name.includes(":");
}

/**
 * الـendpoint الآمن، أو `null` لو مش اشتراك متصفح حقيقي.
 * الشروط: `https` · بلا مستخدم/كلمة سر في العنوان · نطاق من قائمة خدمات Push · مش عنوان IP حرفي.
 */
export function safePushEndpoint(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (literalIp(url.hostname)) return null;
  if (!allowedHost(url.hostname)) return null;
  return url.href;
}
