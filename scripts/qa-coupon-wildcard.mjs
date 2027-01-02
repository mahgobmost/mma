#!/usr/bin/env node
// هل `%` و`_` لسه شغالين كـwildcards في كود الكوبون؟ — قياس سلوكي على الراوت نفسه.
//
// الاختبار بيسأل الراوت الحقيقي بـ`preview: true` (تسعير بلا كتابة أوردر)، فمفيش أوردر بيتعمل ومفيش فلوس
// بتتحرك. وبيغطي **الحالة اللي الثغرة بتنجح فيها**: متجر عليه كوبون واحد بس.
//
//   node scripts/qa-coupon-wildcard.mjs --slug sfha-akhtbar-al-403 --product <uuid> --code SAVE10
//   node scripts/qa-coupon-wildcard.mjs ... --base https://mma.mahgobmost.workers.dev --json
//
// المتوقع بعد الإصلاح: `%` و`_` → **422** ومفيش خصم. والكود الشرعي → **200** ومعه خصم.
import { argv, env, exit } from "node:process";

function arg(name, fallback = "") {
  const i = argv.indexOf(`--${name}`);
  return i > -1 && argv[i + 1] ? argv[i + 1] : fallback;
}

const base = arg("base", env.BASE_URL ?? "https://mma.mahgobmost.workers.dev").replace(/\/+$/, "");
const slug = arg("slug", env.STORE_SLUG ?? "");
const product = arg("product", env.PRODUCT_ID ?? "");
const goodCode = arg("code", env.COUPON_CODE ?? "");
const governorate = arg("governorate", env.GOVERNORATE ?? "");
const asJson = argv.includes("--json");
const only = arg("only", "");
// حد الراوت ١٠ طلبات/دقيقة لكل IP. الاختبار بيسيب ٧ ثواني بين الطلبات، وإلا بيفشل بسبب الحد بدل ما
// يفشل بسبب الثغرة — والفشل الغلط بيكسب ثقة غلط.
const paceMs = Number(arg("pace", "7000")) || 7000;

if (!slug || !product || !governorate) {
  console.error("محتاج --slug و--product و--governorate (محافظة ليها سعر شحن على المتجر). من غيرهم الرد بيرجع no_rate قبل ما يوصل للكوبون، فالاختبار مش بيقيس حاجة.");
  exit(2);
}

const attempts = [
  { label: "%", coupon: "%", expect: "rejected" },
  { label: "_", coupon: "_", expect: "rejected" },
  { label: "SAVE_10", coupon: "SAVE_10", expect: "rejected_or_refused" },
  { label: "حروف صغيرة لكود مش موجود", coupon: "zzzz99", expect: "rejected" },
];
if (goodCode) attempts.push({ label: `الكود الشرعي ${goodCode}`, coupon: goodCode, expect: "accepted" });

async function preview(coupon) {
  const response = await fetch(`${base}/api/store/order`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ slug, productId: product, quantity: 1, preview: true, coupon, governorate }),
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, code: body.code ?? null, message: body.message ?? null, discount: body.discount ?? body.total?.discount ?? null };
}

const selected = only ? attempts.filter((a) => a.label.includes(only) || a.coupon === only) : attempts;
const results = [];
for (const [index, attempt] of selected.entries()) {
  if (index > 0) await new Promise((resolve) => setTimeout(resolve, paceMs));
  const result = await preview(attempt.coupon);
  // «مرفوض» يعني 422 برسالة كوبون — مش 200 بخصم.
  const rejected = result.status === 422 && typeof result.code === "string" && result.code.startsWith("coupon_");
  const accepted = result.status === 200;
  const ok = attempt.expect === "accepted" ? accepted : rejected;
  results.push({ ...attempt, ...result, ok });
}

if (asJson) {
  console.log(JSON.stringify({ base, slug, results, ok: results.every((r) => r.ok) }, null, 2));
} else {
  for (const row of results) {
    console.log(`${row.ok ? "عدّى" : "فشل"} · ${row.label} → ${row.status} ${row.code ?? ""} ${row.message ? `· ${String(row.message).slice(0, 60)}` : ""}`);
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? "عدّى: النمط مابيوسّعش الكود." : `فشل: ${failed.map((r) => r.label).join(", ")}`);
}

exit(results.every((r) => r.ok) ? 0 : 1);
