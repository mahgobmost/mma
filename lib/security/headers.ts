// هيدرات الأمان — مصدر واحد، وبيتطبق من `middleware.ts` على كل رد.
//
// كان الرد بيطلع بلا هيدر أمني واحد (مقيس بالـcurl على / و/login و/s/… في ٢ يناير): مفيش HSTS،
// مفيش nosniff، مفيش منع تأطير. الشاشات الداخلية كانت قابلة للتأطير من أي أصل، وأي XSS كان بيشتغل
// بلا أي قيد من المتصفح. ده الملف الوحيد اللي بيحدد الهيدرات، والـmiddleware هو المكان الوحيد اللي بيطبقها.
//
// سياسة الـCSP على مرحلتين، ومقصود:
//   ١) `CSP_ENFORCED` — توجيهات مش بتمنع أي حاجة بترسم أو بتنفّذ: التأطير، والأوبجكت، والـbase،
//      ووجهة الفورم. مفيش سكريبت ولا صورة بتتأثر، فمفيش سلوك بيتغير غير اللي البند بيقوله.
//   ٢) `CSP_REPORT_ONLY` — السياسة الكاملة (script/style/connect) في وضع التقرير بس: بتبلّغ ومش بتمنع.
//      كده بنقيس اللي كان هيتكسر (بكسلات التاجر، سكريبتات Next المضمّنة) قبل ما نمنعها في دفعة تانية.
export type Header = { key: string; value: string };

export const SECURITY_HEADERS: Header[] = [
  // سنتين، وبدون preload: workers.dev على قايمة النطاقات العامة، وpreload عليها بيترفض.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // SAMEORIGIN مش DENY: شاشات المعاينة في /pages/edit و/report و/landing بتأطّر صفحات من نفس الأصل.
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // allow-popups: مصادقة Supabase وفتح روابط التاجر في تاب جديد لازم يفضلوا شغالين.
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

/** التوجيهات اللي مابتأثرش على أي رسم أو تنفيذ — فبتتفرض من أول يوم. */
export const CSP_ENFORCED = "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";

/**
 * السياسة الكاملة، في وضع التقرير بس.
 *
 * `'unsafe-inline'` و`'unsafe-eval'` موجودين هنا عن قصد: سكريبتات Next المضمّنة، وسكريبت الثيم في
 * `app/layout.tsx`، وبكسلات التاجر (GA4/Meta/TikTok) كلها بتتحقن inline. السياسة دي بتقيس مش بتمنع،
 * فوجودهم فيها مش تنازل عن الأمان — هو الطريقة الوحيدة نعرف إيه اللي هيتكسر قبل ما نمنعه.
 */
export const CSP_REPORT_ONLY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://connect.facebook.net https://analytics.tiktok.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "media-src 'self' blob: https:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://region1.google-analytics.com https://analytics.tiktok.com https://connect.facebook.net",
  "frame-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "report-uri /api/csp-report",
  "report-to csp",
].join("; ");

/** نفس الوجهة بالشكل اللي المتصفحات الحديثة بتقراه. */
export const CSP_REPORT_GROUP = JSON.stringify({ group: "csp", max_age: 10800, endpoints: [{ url: "/api/csp-report" }] });

/** كل الهيدرات، جاهزة للرد. */
export function securityHeaders(): Header[] {
  return [
    ...SECURITY_HEADERS,
    { key: "Content-Security-Policy", value: CSP_ENFORCED },
    { key: "Content-Security-Policy-Report-Only", value: CSP_REPORT_ONLY },
    { key: "Report-To", value: CSP_REPORT_GROUP },
  ];
}

/**
 * بتحط الهيدرات على أي `Headers` — مرة واحدة، وبلا مساس بأي هيدر تاني.
 * النداء التاني بنفس القيم مش بيغيّر حاجة (idempotent)، عشان أي مسار بيحط هيدره بنفسه مايتضاعفش.
 */
export function applySecurityHeaders(headers: Headers): void {
  for (const header of securityHeaders()) {
    if (headers.get(header.key) !== header.value) headers.set(header.key, header.value);
  }
}
