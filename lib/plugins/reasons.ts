// A plugin that cannot run says why — in Arabic, on the screen, with the code kept for the log.
//
// `plugin_runs.error_text` stores what the server said (`plugin_http_off: PLUGIN_HTTP مش on`,
// `endpoint_missing`, `host_not_allowed: api.example.com`). That text is for whoever reads the log. A
// merchant pressing «شغّله» needs a sentence she can act on, not a snake_case code, so the screen
// translates and the row keeps the original.
const REASONS: Array<{ match: RegExp; text: (rest: string) => string }> = [
  {
    match: /^plugin_http_off/,
    text: () => "إرسال البلاگنز مش مفعّل على السيرفر — كلّم الدعم يفعّله، وبعدها الزرار هيشتغل.",
  },
  { match: /^endpoint_missing/, text: () => "البلاگن مش متسجّل له عنوان (endpoint) في إعداداته." },
  { match: /^endpoint_not_https/, text: () => "عنوان البلاگن لازم يبدأ بـhttps." },
  { match: /^endpoint_invalid/, text: () => "عنوان البلاگن مش عنوان صالح." },
  { match: /^allow_hosts_missing/, text: () => "مفيش قائمة هوستات مسموحة في إعدادات البلاگن." },
  { match: /^host_not_allowed/, text: (rest) => `الهوست «${rest.trim()}» مش في قائمة الهوستات المسموحة.` },
  { match: /^method_not_allowed/, text: (rest) => `نوع الطلب «${rest.trim()}» مش مسموح.` },
  { match: /^credential_missing/, text: (rest) => `المفتاح «${rest.trim()}» مش متسجّل في إعدادات السيرفر.` },
];

/** True when the reason means the whole feature is off, not this one plugin's configuration. */
export function isServerWide(reason: string | null | undefined): boolean {
  return /^plugin_http_off/.test((reason ?? "").trim());
}

/** The sentence a person reads. An unknown code is passed through, because hiding it helps nobody. */
export function pluginReasonText(reason: string | null | undefined): string {
  const raw = (reason ?? "").trim();
  if (!raw) return "بلا سبب مسجل";
  const [code, ...rest] = raw.split(":");
  const joined = rest.join(":").trim();
  const found = REASONS.find((entry) => entry.match.test(code ?? ""));
  return found ? found.text(joined) : raw;
}
