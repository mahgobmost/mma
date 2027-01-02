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

/**
 * السياسة المفروضة — بقت بتمنع السكربتات كمان، مش بس التأطير.
 *
 * قبل كده `script-src` كان كله في وضع التقرير، يعني XSS كان بيشتغل بلا قيد والتوكنات في `localStorage`.
 * دلوقتي كل سكربت لازم يكون: من نفس الأصل، أو معاه nonce اللي الرد ده ولّده، أو من مضيف تحليلات
 * معروف بالاسم. `unsafe-inline` اتشال خالص، و`unsafe-eval` في التطوير بس.
 *
 * `strict-dynamic` **مش مستخدم**: بيوسّع الثقة لكل سكربت يحمّله سكربت موثوق، وده بيخلي nonce أقل قيمة
 * مما بيدّي. المضيفين المسموحين بالاسم (GTM/Facebook/TikTok) بياخدوا nonce على السكربت بتاعهم.
 */
export type CspMode = "app" | "store";

/**
 * السياسة المفروضة، وقرارها **مقسّم بالمسار** — وهو قرار مكتوب في `docs/security/csp.md`:
 *
 * · `app` — الشاشات المسجّلة (`/dashboard`, `/orders`, `/products`, `/customers`, `/settings`,
 *   `/studio`, و`/api/*` المحمي): كل سكربت لازم nonce الرد ده أو نفس الأصل أو مضيف تحليلات بالاسم.
 *   مفيش `unsafe-inline`. دي الشاشات اللي فيها توكنات في `localStorage`، وهي أصلًا dynamic.
 * · `store` — صفحة المتجر واللاندنج العامة (`/s/*`, `/l/*`): `'unsafe-inline'` **مسموح ومفروض**،
 *   لأن الزائر مالوش جلسة ولا توكن يتسرق، والأولوية الأداء: الـnonce كان هيخلّي الصفحة dynamic.
 *   باقي التوجيهات (connect/img/frame/object/base/form) مفروضة زي ما هي.
 */
export function cspEnforced(mode: CspMode, nonce = ""): string {
  const hosts = ["https://www.googletagmanager.com", "https://connect.facebook.net", "https://analytics.tiktok.com"];
  const dev = process.env.NODE_ENV !== "production" ? ["'unsafe-eval'"] : [];
  const script =
    mode === "app"
      ? ["'self'", `'nonce-${nonce}'`, ...hosts, ...dev]
      : ["'self'", "'unsafe-inline'", ...hosts, ...dev];
  return [
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    `script-src ${script.join(" ")}`,
    // الأنماط لسه محتاجة inline: Next بيحقن CSS حرج في الصفحة، والتاجر بيكتب ألوانه كـstyle.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://region1.google-analytics.com https://analytics.tiktok.com https://connect.facebook.net",
    "frame-src 'self' https://www.googletagmanager.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "report-uri /api/csp-report",
    "report-to csp",
  ].join("; ");
}

/** المسارات العامة: متجر ولاندنج. الباقي شاشات التطبيق. */
export function cspModeFor(pathname: string): CspMode {
  return pathname.startsWith("/s/") || pathname.startsWith("/l/") || pathname === "/offline" ? "store" : "app";
}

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

/** كل الهيدرات، جاهزة للرد. الـnonce بيتولّد لكل رد — مفيش قيمة ثابتة تتخمّن. */
export function securityHeaders(mode: CspMode, nonce: string): Header[] {
  return [
    ...SECURITY_HEADERS,
    { key: "Content-Security-Policy", value: cspEnforced(mode, nonce) },
    // هيدر التقرير اتشال: كان بيحمل سياسة **أوسع** من المفروضة (`unsafe-inline`/`unsafe-eval`)، فالتقارير
    // اللي بتروح `/api/csp-report` كانت بتقيس سياسة متجاوَزة — ضجيج مش إشارة. السياسة المفروضة نفسها
    // فيها `report-uri`/`report-to`، فالتقارير الحقيقية بتوصل من غير الهيدر ده.
    { key: "Report-To", value: CSP_REPORT_GROUP },
  ];
}

/**
 * بتحط الهيدرات على أي `Headers` — مرة واحدة، وبلا مساس بأي هيدر تاني.
 * النداء التاني بنفس القيم مش بيغيّر حاجة (idempotent)، عشان أي مسار بيحط هيدره بنفسه مايتضاعفش.
 */
export function applySecurityHeaders(headers: Headers, mode: CspMode, nonce: string): void {
  for (const header of securityHeaders(mode, nonce)) {
    if (headers.get(header.key) !== header.value) headers.set(header.key, header.value);
  }
}
