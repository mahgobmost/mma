// The landing page, built from the product's own facts, arranged for one job: the order.
//
// Everything factual comes from the product data — name, price, the computed discount, the store's
// own pictures, the three bundles, the trust lines, the confirmed specifications, what is in the
// box, and the store's own rating. The writer supplies only the selling lines. The layout is built
// for a phone first: the first screen carries the picture, the name, the price and the button, a
// sticky bar keeps the price and the button in reach after scrolling, the bundles update the total
// inside the form, and a submitted order gets a real confirmation with its own number.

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
  rating?: { value: number; count: number } | null;
  whatsapp?: string | null;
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
  const priceLine = `${money(facts.price, facts.currency)} بدل ${money(facts.wasPrice, facts.currency)}`;

  const bundleOptions = facts.bundles
    .map((b, i) => `<option value="${esc(String(b.price))}" ${i === 0 ? "selected" : ""}>${esc(b.label)} — ${esc(money(b.price, facts.currency))}</option>`)
    .join("");

  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(facts.name)} — ${esc(priceLine)}</title>
<meta name="description" content="${esc(copy.subhead || facts.name)}">
<style>
:root{--ink:#0b1220;--muted:#5a6472;--line:#e5e8ee;--accent:#00163A;--soft:#f6f7f9;--ok:#0b7a3b}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;color:var(--ink);background:#fff;line-height:1.8}
.wrap{max-width:1000px;margin:0 auto;padding:0 16px}
.strip{background:var(--accent);color:#fff;font-size:12px;padding:7px 12px;text-align:center}
header.top{display:flex;justify-content:space-between;align-items:center;padding:10px 16px;border-bottom:1px solid var(--line)}
.brand{font-weight:800}
section{padding:22px 0;border-bottom:1px solid var(--line)}
h1{font-size:26px;line-height:1.35;margin:0 0 8px}
h2{font-size:20px;margin:0 0 12px}
.sub{color:var(--muted);margin:0 0 12px;font-size:16px}
.hero{display:grid;gap:16px;grid-template-columns:1fr 1fr;align-items:start}
.hero img{width:100%;border-radius:14px;display:block;background:var(--soft)}
.gallery{display:flex;gap:8px;margin-top:8px}
.gallery img{width:33%;border-radius:10px;background:var(--soft)}
.price{display:flex;align-items:baseline;gap:8px;margin:4px 0}
.now{font-size:26px;font-weight:800}
.was{color:var(--muted);text-decoration:line-through}
.off{background:#e6ebf3;color:var(--accent);border-radius:999px;padding:2px 10px;font-size:13px;font-weight:700}
.rating{display:inline-flex;align-items:center;gap:6px;font-size:13px;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:4px 10px;margin:6px 0}
.btn{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:800;border:0;cursor:pointer;font-size:16px;width:100%;text-align:center}
.trustline{font-size:13px;color:var(--muted);margin:8px 0 0}
ul.benefits{list-style:none;padding:0;margin:0;display:grid;gap:8px}
ul.benefits li{padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--soft)}
.trust{display:flex;flex-wrap:wrap;gap:8px;padding:0;list-style:none;margin:0}
.trust li{border:1px solid var(--line);border-radius:999px;padding:5px 11px;font-size:13px}
.specs{width:100%;border-collapse:collapse}
.specs td{border-bottom:1px solid var(--line);padding:9px 4px;font-size:14px}
.specs td:first-child{color:var(--muted);width:42%}
form.order{display:grid;gap:10px;background:var(--soft);padding:14px;border-radius:14px}
form.order label{display:flex;flex-direction:column;gap:4px;font-size:14px}
form.order input,form.order select,form.order textarea{padding:12px;border:1px solid var(--line);border-radius:10px;font:inherit;background:#fff;width:100%}
.total{display:flex;justify-content:space-between;font-weight:800;font-size:16px;padding:6px 2px}
.msg{margin:8px 0 0;font-weight:700}
.msg.err{color:#991b1b}.msg.ok{color:var(--ok)}
.wa{position:fixed;left:14px;bottom:76px;background:#25d366;color:#fff;border-radius:999px;padding:10px 14px;text-decoration:none;font-weight:800;font-size:14px;box-shadow:0 6px 18px rgba(0,0,0,.18);z-index:40}
.sticky{position:fixed;right:0;left:0;bottom:0;background:#fff;border-top:1px solid var(--line);padding:8px 12px;display:none;align-items:center;justify-content:space-between;gap:10px;z-index:50;box-shadow:0 -4px 16px rgba(0,0,0,.08)}
.sticky.show{display:flex}
.sticky .p{font-weight:800;font-size:15px}
.sticky .p small{display:block;color:var(--muted);font-weight:400;font-size:11px}
.sticky .btn{width:auto;padding:12px 18px}
.faq dt{font-weight:700;margin-top:12px;font-size:15px}.faq dd{margin:2px 0 0;color:var(--muted);font-size:14px}
footer{padding:22px 16px 90px;text-align:center;color:var(--muted);font-size:12px}
@media(max-width:760px){.hero{grid-template-columns:1fr}h1{font-size:22px}body{padding-bottom:64px}}
</style></head><body>
<div class="strip">${esc(facts.trust.slice(0, 3).join(" · "))}</div>
<header class="top"><span class="brand">${esc(facts.brand)}</span><a class="btn" style="width:auto;padding:10px 16px" href="#order">${cta(0)}</a></header>

<div class="wrap">
<section class="hero">
  <div>
    ${hero ? `<img src="${esc(hero)}" alt="${esc(facts.name)}" width="480" height="480" fetchpriority="high">` : ""}
    ${gallery.length ? `<div class="gallery">${gallery.map((src) => `<img src="${esc(src)}" alt="${esc(facts.name)}" width="160" height="160" loading="lazy">`).join("")}</div>` : ""}
  </div>
  <div>
    <h1>${esc(copy.headline)}</h1>
    <p class="sub">${esc(copy.subhead)}</p>
    <div class="price"><span class="now">${esc(money(facts.price, facts.currency))}</span><span class="was">${esc(money(facts.wasPrice, facts.currency))}</span>${off ? `<span class="off">خصم ${off}%</span>` : ""}</div>
    ${facts.rating ? `<div class="rating">⭐ ${facts.rating.value} من ${facts.rating.count} تقييمات على المتجر</div>` : ""}
    <a class="btn" href="#order">${cta(1)}</a>
    <p class="trustline">${esc(facts.trust.slice(0, 3).join(" · "))}</p>
  </div>
</section>

<section>
  <h2>ليه ${esc(facts.name)}</h2>
  <ul class="benefits">${copy.benefits.slice(0, 6).map((b) => `<li>${esc(b)}</li>`).join("")}</ul>
  <p style="margin-top:14px"><a class="btn" href="#order">${cta(2)}</a></p>
</section>

<section>
  <h2>المواصفات</h2>
  <table class="specs"><tbody>
    ${facts.specs.map((spec) => `<tr><td>${esc(spec.label)}</td><td>${esc(spec.value)}</td></tr>`).join("")}
  </tbody></table>
  ${facts.inBox.length ? `<p class="trustline"><strong>اللي في العلبة:</strong> ${esc(facts.inBox.join(" · "))}</p>` : ""}
</section>

<section>
  <h2>الضمان والثقة</h2>
  <ul class="trust">${facts.trust.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>
</section>

<section id="order">
  <h2>اطلبي ${esc(facts.name)}</h2>
  <form class="order" id="order-form" novalidate>
    <label>الاسم<input name="name" required autocomplete="name"></label>
    <label>الموبايل<input name="phone" required inputmode="tel" autocomplete="tel" placeholder="01xxxxxxxxx"></label>
    <label>المحافظة
      <select name="governorate" required>
        <option value="">اختاري</option>
        ${facts.governorates.map((g) => `<option value="${esc(g)}">${esc(g)}</option>`).join("")}
      </select>
    </label>
    <label>العرض
      <select name="bundle" id="bundle">${bundleOptions}</select>
    </label>
    <label>العنوان بالتفصيل<textarea name="address" rows="2" required></textarea></label>
    <div class="total"><span>الإجمالي</span><span id="total">${esc(money(facts.price, facts.currency))}</span></div>
    <button class="btn" type="submit">${cta(3)}</button>
    <p class="msg" id="order-msg" hidden></p>
    <p class="trustline">${facts.cod ? "الدفع عند الاستلام — بتشوفيها قبل ما تدفعي" : ""}${facts.freeShipping ? " · شحن مجاني" : ""}</p>
  </form>
</section>

<section>
  <h2>أسئلة بتتكرر</h2>
  <dl class="faq">${copy.faqs.slice(0, 6).map((f) => `<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join("")}</dl>
</section>
</div>

${facts.whatsapp ? `<a class="wa" href="https://wa.me/${esc(facts.whatsapp)}" target="_blank" rel="noopener">واتساب</a>` : ""}
<div class="sticky" id="sticky">
  <div class="p">${esc(money(facts.price, facts.currency))} <small>${esc(money(facts.wasPrice, facts.currency))}</small></div>
  <a class="btn" href="#order">${cta(0)}</a>
</div>
<footer>${esc(facts.brand)} · ${esc(facts.trust.join(" · "))}</footer>

<script>
(function () {
  var form = document.getElementById("order-form");
  var bundle = document.getElementById("bundle");
  var total = document.getElementById("total");
  var msg = document.getElementById("order-msg");
  var currency = ${JSON.stringify(facts.currency)};
  var sticky = document.getElementById("sticky");

  function renderTotal() {
    var value = Number(bundle.value || 0);
    total.textContent = value.toLocaleString("en-US") + " " + currency;
  }
  bundle.addEventListener("change", renderTotal);
  renderTotal();

  window.addEventListener("scroll", function () {
    if (window.scrollY > 320) sticky.classList.add("show");
    else sticky.classList.remove("show");
  }, { passive: true });

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    var data = Object.fromEntries(new FormData(form).entries());
    var label = bundle.options[bundle.selectedIndex].text.split(" — ")[0];
    if (!data.name || !data.phone || !data.governorate || !data.address) {
      msg.hidden = false; msg.className = "msg err"; msg.textContent = "كمّلي الاسم والموبايل والمحافظة والعنوان.";
      return;
    }
    msg.hidden = false; msg.className = "msg"; msg.textContent = "بنبعت طلبك…";
    var orderId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
    try {
      var res = await fetch("/api/landing/order", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: orderId, landingId: window.__LANDING_ID__ || null, bundle: label, total: Number(bundle.value || 0), name: data.name, phone: data.phone, governorate: data.governorate, address: data.address }),
      });
      var json = await res.json();
      if (json.ok) {
        form.innerHTML = '<div style="text-align:center;padding:10px 0">'
          + '<h2 style="margin:0 0 6px">وصلنا طلبك ✅</h2>'
          + '<p style="margin:0 0 4px">رقم الطلب: <strong>' + orderId.slice(0, 8).toUpperCase() + '</strong></p>'
          + '<p class="trustline">هنكلمك على ' + data.phone + ' لتأكيد العنوان. بعد التأكيد بيوصلك خلال ٢-٤ أيام، والدفع عند الاستلام.</p>'
          + '</div>';
        sticky.classList.remove("show");
      } else {
        msg.className = "msg err";
        msg.textContent = json.message || "مقدرناش نسجّل الطلب — جرّبي تاني.";
      }
    } catch (error) {
      msg.className = "msg err";
      msg.textContent = "النت واقع عندك — جرّبي تاني بعد شوية.";
    }
  });
})();
</script>
</body></html>`;
}
