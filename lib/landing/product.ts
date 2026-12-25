// The landing page, built from the product's own facts.
//
// The rule that shaped this file: every number, every promise and every picture on the page comes
// from the product data or the brand brain. The writer fills the words — the headline, the six
// benefits, the six answers, the calls to action — but the page itself puts the name, the price,
// the bundles, the trust lines, the specifications and the order form in place, so a page can never
// ship with an empty price again.

export type ProductFacts = {
  name: string;
  brand: string;
  price: number;
  wasPrice: number;
  currency: string;
  images: string[];
  bundles: Array<{ qty: number; price: number; label: string }>;
  trust: string[];
  specs: Array<{ label: string; value: string }>;
  inBox: string[];
  governorates: string[];
  freeShipping: boolean;
  cod: boolean;
  returnDays: number;
  warranty: string;
  /** SAVE10 is the only coupon the owner confirmed. */
  coupon?: { code: string; value: number } | null;
};

export type LandingCopy = {
  headline: string;
  subhead: string;
  benefits: string[];
  faqs: Array<{ q: string; a: string }>;
  ctas: string[];
  closing: string;
};

const esc = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const money = (value: number, currency: string): string => `${value.toLocaleString("en-US")} ${currency}`;

/** The discount is computed from the two prices the product states, never invented. */
export function discountPercent(price: number, wasPrice: number): number {
  if (!wasPrice || wasPrice <= price) return 0;
  return Math.round(((wasPrice - price) / wasPrice) * 100);
}

export function renderProductLanding(facts: ProductFacts, copy: LandingCopy): string {
  const off = discountPercent(facts.price, facts.wasPrice);
  const ctas = copy.ctas.length ? copy.ctas : ["اطلبيها دلوقتي"];
  const cta = (i: number): string => esc(ctas[i % ctas.length] ?? ctas[0]!);
  const hero = facts.images[0];
  const gallery = facts.images.slice(1, 4);

  const bundles = facts.bundles
    .map(
      (bundle, i) => `<label class="bundle">
        <input type="radio" name="bundle" value="${esc(bundle.label)}" ${i === 0 ? "checked" : ""}>
        <span class="bundle-main">${esc(bundle.label)}</span>
        <span class="bundle-price">${esc(money(bundle.price, facts.currency))}</span>
      </label>`,
    )
    .join("");

  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(facts.name)} — ${esc(facts.brand)}</title>
<style>
:root{--ink:#12161c;--muted:#5a6472;--line:#e5e8ee;--accent:#00163A;--soft:#f6f7f9}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;color:var(--ink);background:#fff;line-height:1.8}
.wrap{max-width:1080px;margin:0 auto;padding:0 16px}
.strip{background:var(--ink);color:#fff;font-size:13px;padding:8px 16px;text-align:center}
header.top{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;border-bottom:1px solid var(--line)}
.brand{font-weight:800}
section{padding:28px 0;border-bottom:1px solid var(--line)}
h1{font-size:30px;line-height:1.35;margin:0 0 10px}
h2{font-size:22px;margin:0 0 14px}
.sub{color:var(--muted);margin:0 0 18px;font-size:17px}
.hero{display:grid;gap:18px;grid-template-columns:1.1fr .9fr;align-items:center}
.hero img{width:100%;border-radius:16px;display:block;background:var(--soft)}
.gallery{display:flex;gap:10px;margin-top:12px}
.gallery img{width:33%;border-radius:12px;background:var(--soft)}
.price{display:flex;align-items:baseline;gap:10px;margin:6px 0 4px}
.now{font-size:28px;font-weight:800}
.was{color:var(--muted);text-decoration:line-through}
.off{background:#e6ebf3;color:#00163A;border-radius:999px;padding:2px 10px;font-size:13px;font-weight:700}
.btn{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;padding:14px 24px;border-radius:12px;font-weight:800;border:0;cursor:pointer;font-size:16px}
.btn.wide{display:block;text-align:center}
ul.benefits{list-style:none;padding:0;margin:0;display:grid;gap:10px;grid-template-columns:1fr 1fr}
ul.benefits li{padding:12px 14px;border:1px solid var(--line);border-radius:12px;background:var(--soft)}
.trust{display:flex;flex-wrap:wrap;gap:10px;padding:0;list-style:none;margin:0}
.trust li{border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:14px}
.specs{width:100%;border-collapse:collapse}
.specs td{border-bottom:1px solid var(--line);padding:10px 4px}
.specs td:first-child{color:var(--muted);width:40%}
.bundles{display:grid;gap:10px;grid-template-columns:repeat(3,1fr)}
.bundle{display:flex;flex-direction:column;gap:4px;border:1px solid var(--line);border-radius:12px;padding:12px;cursor:pointer}
.bundle-main{font-weight:700}
.bundle-price{color:var(--accent);font-weight:800}
.faq dt{font-weight:700;margin-top:14px}.faq dd{margin:4px 0 0;color:var(--muted)}
form.order{display:grid;gap:10px;grid-template-columns:1fr 1fr;background:var(--soft);padding:16px;border-radius:16px}
form.order label{display:flex;flex-direction:column;gap:4px;font-size:14px}
form.order input,form.order select,form.order textarea{padding:12px;border:1px solid var(--line);border-radius:10px;font:inherit;background:#fff}
form.order .full{grid-column:1/-1}
.note{font-size:13px;color:var(--muted);margin-top:8px}
.msg{margin-top:10px;font-weight:700}
footer{padding:26px 16px;text-align:center;color:var(--muted);font-size:13px}
@media(max-width:760px){.hero{grid-template-columns:1fr}ul.benefits{grid-template-columns:1fr}.bundles{grid-template-columns:1fr}h1{font-size:24px}form.order{grid-template-columns:1fr}}
</style></head><body>
<div class="strip">${esc(facts.trust.slice(0, 3).join(" · "))}</div>
<header class="top"><span class="brand">${esc(facts.brand)}</span><a class="btn" href="#order">${cta(0)}</a></header>

<div class="wrap">
<section class="hero">
  <div>
    <h1>${esc(copy.headline)}</h1>
    <p class="sub">${esc(copy.subhead)}</p>
    <div class="price">
      <span class="now">${esc(money(facts.price, facts.currency))}</span>
      <span class="was">${esc(money(facts.wasPrice, facts.currency))}</span>
      ${off ? `<span class="off">خصم ${off}%</span>` : ""}
    </div>
    <p class="note">${esc(facts.name)} · ${facts.cod ? "الدفع عند الاستلام والمعاينة قبل الدفع" : ""}${facts.freeShipping ? " · شحن مجاني" : ""}</p>
    <a class="btn" href="#order" style="margin-top:12px">${cta(1)}</a>
  </div>
  <div>
    ${hero ? `<img src="${esc(hero)}" alt="${esc(facts.name)}" loading="eager">` : ""}
    ${gallery.length ? `<div class="gallery">${gallery.map((src) => `<img src="${esc(src)}" alt="${esc(facts.name)}" loading="lazy">`).join("")}</div>` : ""}
  </div>
</section>

<section>
  <h2>ليه ${esc(facts.name)}</h2>
  <ul class="benefits">${copy.benefits.slice(0, 6).map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
</section>

<section>
  <h2>المواصفات</h2>
  <table class="specs"><tbody>
    ${facts.specs.map((spec) => `<tr><td>${esc(spec.label)}</td><td>${esc(spec.value)}</td></tr>`).join("")}
  </tbody></table>
  ${facts.inBox.length ? `<p class="note"><strong>اللي في العلبة:</strong> ${esc(facts.inBox.join(" · "))}</p>` : ""}
</section>

<section>
  <h2>الضمان والثقة</h2>
  <ul class="trust">${facts.trust.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
</section>

<section>
  <h2>اختاري العرض</h2>
  <div class="bundles">${bundles}</div>
  <p class="note">${facts.coupon ? `كوبون ${esc(facts.coupon.code)} بخصم ${facts.coupon.value} ${esc(facts.currency)} — بيتطبّق في صفحة الطلب.` : ""}</p>
</section>

<section id="order">
  <h2>اطلبي ${esc(facts.name)}</h2>
  <form class="order" id="order-form">
    <label>الاسم<input name="name" required autocomplete="name"></label>
    <label>الموبايل<input name="phone" required inputmode="tel" autocomplete="tel"></label>
    <label>المحافظة
      <select name="governorate" required>
        <option value="">اختاري</option>
        ${facts.governorates.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join("")}
      </select>
    </label>
    <label>العرض
      <select name="bundle">
        ${facts.bundles.map((b) => `<option value="${esc(b.label)}">${esc(b.label)} — ${esc(money(b.price, facts.currency))}</option>`).join("")}
      </select>
    </label>
    <label class="full">العنوان بالتفصيل<textarea name="address" rows="2" required></textarea></label>
    <div class="full"><button class="btn wide" type="submit">${cta(2)}</button></div>
    <p class="msg full" id="order-msg" hidden></p>
  </form>
  <p class="note">${esc(copy.closing)}</p>
</section>

<section>
  <h2>أسئلة بتتكرر</h2>
  <dl class="faq">
    ${copy.faqs.slice(0, 6).map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}
  </dl>
</section>
</div>

<footer>${esc(facts.brand)} · ${esc(facts.trust.join(" · "))}</footer>

<script>
document.getElementById("order-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const msg = document.getElementById("order-msg");
  const data = Object.fromEntries(new FormData(form).entries());
  msg.hidden = false;
  msg.textContent = "بنبعت طلبك…";
  try {
    const res = await fetch("/api/landing/order", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ landingId: window.__LANDING_ID__ || null, ...data }),
    });
    const json = await res.json();
    msg.textContent = json.ok ? "وصلنا طلبك، هنكلمك على الرقم اللي كتبتيه." : "مقدرناش نسجّل الطلب: " + (json.message || json.code || "حاولي تاني");
    if (json.ok) form.reset();
  } catch (error) {
    msg.textContent = "النت واقع عندك — جرّبي تاني بعد شوية.";
  }
});
</script>
</body></html>`;
}
