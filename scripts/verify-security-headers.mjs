#!/usr/bin/env node
// يفشل لو أي هيدر أمني ناقص على الحي المنشور — البوابة اللي بند الأمن بيتقفل عليها.
//
//   node scripts/verify-security-headers.mjs --base https://mma.mahgobmost.workers.dev
//
// يقرا /api/build الأول ويسجّل الـSHA، وبعدين يقيس على ثلاث صفحات: الجذر، تسجيل الدخول، وصفحة متجر.
// أي هيدر ناقص = خروج بكود ١ وطباعة الاسم والقيمة المتوقعة. مفيش تخمين: اللي مش مقيس بيتطبع «غير مقيس».
const BASE = (process.argv.find((a) => a.startsWith("--base="))?.split("=")[1] ??
  (process.argv.includes("--base") ? process.argv[process.argv.indexOf("--base") + 1] : "")) ||
  "https://mma.mahgobmost.workers.dev";

const REQUIRED = [
  { key: "strict-transport-security", must: /max-age=(\d+)/i, atLeast: 31536000, why: "HSTS سنة على الأقل" },
  { key: "x-content-type-options", equals: "nosniff", why: "منع تخمين النوع" },
  { key: "x-frame-options", oneOf: ["sameorigin", "deny"], why: "منع التأطير من أصل آخر" },
  { key: "referrer-policy", oneOf: ["strict-origin-when-cross-origin", "no-referrer", "same-origin"], why: "تسريب أقل للمراجع" },
  { key: "permissions-policy", must: /camera=\(\)/, why: "إغلاق الكاميرا والميكروفون" },
  { key: "content-security-policy", must: /frame-ancestors\s+'self'|frame-ancestors\s+'none'/i, why: "CSP بحد أدنى يمنع التأطير" },
];

async function slug() {
  try {
    const xml = await (await fetch(`${BASE}/sitemap.xml`)).text();
    const m = xml.match(/\/s\/([^<]+)<\/loc>/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function check(path, headers) {
  const problems = [];
  for (const rule of REQUIRED) {
    const value = headers.get(rule.key);
    if (!value) {
      problems.push(`${rule.key} ناقص (${rule.why})`);
      continue;
    }
    const lower = value.toLowerCase();
    if (rule.equals && lower !== rule.equals) problems.push(`${rule.key} = ${value} والمتوقع ${rule.equals}`);
    if (rule.oneOf && !rule.oneOf.includes(lower)) problems.push(`${rule.key} = ${value} والمتوقع أحد ${rule.oneOf.join("/")}`);
    if (rule.must && !rule.must.test(value)) problems.push(`${rule.key} = ${value} ومش مطابق لـ${rule.must}`);
    if (rule.atLeast) {
      const n = Number(value.match(rule.must)?.[1] ?? 0);
      if (n < rule.atLeast) problems.push(`${rule.key} max-age=${n} وأقل من ${rule.atLeast}`);
    }
  }
  if (headers.get("x-powered-by")) problems.push(`x-powered-by مكشوف (${headers.get("x-powered-by")})`);
  return problems;
}

const build = await (await fetch(`${BASE}/api/build`)).json().catch(() => ({}));
console.log(`build: ${build.commit ?? "غير مقيس"} · ${build.built_at ?? "غير مقيس"}`);

const store = await slug();
const paths = ["/", "/login", store ? `/s/${store}` : null].filter(Boolean);
let failed = 0;

for (const path of paths) {
  const res = await fetch(`${BASE}${path}`, { redirect: "manual" });
  const problems = check(path, res.headers);
  const status = `HTTP ${res.status}`;
  if (problems.length === 0) {
    console.log(`عدّى  ${path} (${status})`);
    continue;
  }
  failed += 1;
  console.log(`فشل  ${path} (${status})`);
  for (const problem of problems) console.log(`  - ${problem}`);
}

console.log(failed === 0 ? "كل الهيدرات موجودة." : `${failed} صفحة ناقصة الهيدرات.`);
process.exit(failed === 0 ? 0 : 1);
