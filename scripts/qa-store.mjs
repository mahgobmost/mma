#!/usr/bin/env node
// متجر QA على أي ثيم بسطر واحد — داخلي، بحساب تجريبي، ومش متاح للتجار.
//
// ليه: مكتبة الثيمات بتتسلّم «متحققة تقنيًا» (tsc + كونتراست)، ومحدش شافها على متجر حقيقي. الثيم اللي
// بيعدّي الأنواع ويفشل على الشاشة هو بالظبط اللي صاحب النظام بيكرهه. السكربت ده بيعمل متجر صغير
// (صفحة + منتجين بصور) على الثيم المطلوب ويرجّع اللينك، ويتأكد إن الصفحة بترجع 200 وإن الثيم مكتوب فيها.
//
// الاستخدام:
//   node scripts/qa-store.mjs --theme bm-fajr [--slug qa-fajr] [--base https://mma.mahgobmost.workers.dev]
// الإيميل والباسورد **من البيئة بس**: QA_EMAIL / QA_PASSWORD. مفيش قيمة افتراضية في الكود — أي حد
// معاه الأرشيف كان معاه باسورد حساب حقيقي على مشروع الإنتاج.
import { deflateSync } from "node:zlib";

const args = process.argv.slice(2);
const arg = (name, fallback = "") => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const BASE = arg("base", "https://mma.mahgobmost.workers.dev");
const THEME = arg("theme", "bm-fajr");
// مفيش slug افتراضي: الصفحة الموجودة ليها slug، وتغييره بيكسر أي لينك قديم. اللي عايز واحد جديد يقول.
const SLUG = arg("slug", "");
const EMAIL = process.env.QA_EMAIL ?? "";
const PASSWORD = process.env.QA_PASSWORD ?? "";
const SUPABASE = "https://ngxfuixevxvzkibikhub.supabase.co";
const ANON = "sb_publishable_zbGbUzHyseUwQKSM3IxNJA_zC16m48Z";

// مفيش حساب افتراضي: السكربت بيقف ويقول إيه الناقص بدل ما يدخل بحساب مكتوب في الكود.
if (!EMAIL || !PASSWORD) {
  console.error("✗ محتاج QA_EMAIL و QA_PASSWORD في البيئة — مفيش حساب افتراضي في السكربت.");
  process.exit(1);
}

const die = (message) => {
  console.error(`✗ ${message}`);
  process.exit(1);
};

async function signIn() {
  const res = await fetch(`${SUPABASE}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON, "content-type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) die(`تسجيل الدخول فشل (${res.status}) — ${body.error_description ?? body.msg ?? "من غير سبب"}`);
  return body.access_token;
}

/** PNG بلون واحد — صورة حقيقية بحجم معقول، من غير أي مكتبة خارجية. */
function solidPng(width, height, [r, g, b]) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const at = row + 1 + x * 3;
      raw[at] = r;
      raw[at + 1] = g;
      raw[at + 2] = b;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const typed = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crcTable = [];
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
    let crc = 0xffffffff;
    for (const byte of typed) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
    return Buffer.concat([len, typed, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function upload(token, png, name) {
  const form = new FormData();
  form.append("file", new Blob([png], { type: "image/png" }), name);
  form.append("kind", "image");
  const res = await fetch(`${BASE}/api/store/media`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: form });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.url) die(`رفع الصورة فشل (${res.status}) — ${body.message ?? body.code ?? "من غير سبب"}`);
  return body.url;
}

async function main() {
  const token = await signIn();

  // ١) الصفحة: الراوت بيرجّع الصفحة الموجودة لو فيه، فالسكربت آمن يتنفّذ كل مرة.
  const created = await fetch(`${BASE}/api/store/create`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
  const shop = await created.json().catch(() => ({}));
  if (!created.ok || !shop.ok) die(`فتح المتجر فشل (${created.status}) — ${shop.message ?? shop.code ?? "من غير سبب"}`);
  const slug = SLUG || shop.slug;

  // ٢) منتجين بصور حقيقية — الشكل من غير منتجات مش بيتحكم فيه.
  const shots = [
    { name: "منتج QA — أول", price: 249, color: [27, 26, 22] },
    { name: "منتج QA — تاني", price: 399, color: [200, 16, 46] },
  ];
  const products = [];
  for (const [index, shot] of shots.entries()) {
    const url = await upload(token, solidPng(800, 600, shot.color), `qa-${index + 1}.png`);
    const saved = await fetch(`${BASE}/api/products/save`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ action: "create", product: { name: shot.name, price: shot.price, imageUrl: url, active: true, currency: "EGP" } }),
    });
    const body = await saved.json().catch(() => ({}));
    if (!saved.ok || !body.ok) die(`حفظ المنتج فشل (${saved.status}) — ${body.message ?? body.code ?? "من غير سبب"}`);
    products.push(body.product?.id ?? "");
  }

  // ٣) الثيم: الصفحة بتحمل الثيم في `body.theme`، والستورفرونت بيقراه بـ`themeById`.
  const pageId = shop.pageId;
  if (!pageId) die("الراوت مارجّعش رقم الصفحة — مش هقدر أحط الثيم.");
  // القراية الأول: `body` عمود JSON كامل، وPATCH بيستبدله — الكتابة من غير قراية مسحت اسم المتجر
  // واللينك مرة (الصفحة رجّعت 404). الثيم بيتحط على اللي موجود، مش على كائن جديد.
  const before = await fetch(`${SUPABASE}/rest/v1/landing_pages?id=eq.${pageId}&select=body`, {
    headers: { apikey: ANON, authorization: `Bearer ${token}` },
  });
  const current = (await before.json().catch(() => []))[0]?.body ?? {};
  if (!before.ok) die(`قراية الصفحة فشلت (${before.status})`);
  const patched = await fetch(`${SUPABASE}/rest/v1/landing_pages?id=eq.${pageId}`, {
    method: "PATCH",
    headers: { apikey: ANON, authorization: `Bearer ${token}`, "content-type": "application/json", prefer: "return=representation" },
    body: JSON.stringify({
      body: {
        ...current,
        ...(SLUG ? { slug: SLUG } : {}),
        theme: THEME,
        // اسم المتجر: صفحة من غير اسم بتقرا «المتجر» في الهيدر، والتاجر مش هيقدر يحكم على الشكل.
        facts: { ...(current.facts ?? {}), brandName: current.facts?.brandName || "متجر QA" },
      },
    }),
  });
  if (!patched.ok) die(`تركيب الثيم فشل (${patched.status}) — ${(await patched.text()).slice(0, 200)}`);

  // ٤) الإثبات: الصفحة بترجع 200، والثيم مكتوب في الـHTML، والمنتجين ظاهرين.
  const link = `${BASE}/s/${slug}`;
  // الـCDN بيخدم نسخة قديمة لجزء من الثانية بعد الكتابة: محاولة تانية بعد ١.٥ ثانية بدل ما السكربت
  // يقول «الثيم مش واصل» وهو واصل.
  let page = await fetch(link, { headers: { "cache-control": "no-cache" } });
  let html = await page.text();
  if (page.status !== 200 || !html.includes(THEME)) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    page = await fetch(link, { headers: { "cache-control": "no-cache" } });
    html = await page.text();
  }
  // الإثبات: رقم الثيم مكتوب في الصفحة، ولونه مرسوم في `--st-accent`. `--st-price` موجود في كل متجر،
  // فكان شرط `||` بيخلي الفحص يعدّي حتى لو الثيم مامشيش — فاتشال.
  const accent = (html.match(/--st-accent:\s*([^;"\s}]+)/) ?? [])[1] ?? "";
  const themed = html.includes(THEME) && accent.length > 0;
  const twoProducts = shots.every((shot) => html.includes(shot.name));
  console.log(JSON.stringify({ ok: page.status === 200 && themed && twoProducts, link, status: page.status, theme: THEME, accent, themed, twoProducts, pageId, products }, null, 2));
  if (page.status !== 200) die(`الصفحة رجّعت ${page.status}`);
  if (!themed) die("الثيم مش مكتوب في صفحة المتجر — الثيم مش واصل للستورفرونت.");
  if (!twoProducts) die("المنتجين مش ظاهرين على الصفحة.");
}

main().catch((error) => die(String(error?.message ?? error)));
