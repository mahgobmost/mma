// The landing page is a template in this repository, not HTML the model writes.
//
// Why: a model that writes a whole page can produce a broken page, and a broken page is
// worse than no page. Here the model fills named slots with text only; this file checks
// the slots, escapes them, and puts them into a template that is versioned and tested.
// A slot that fails its check is dropped with the question it should have answered — the
// page still renders, one section lighter, and the gap is named instead of hidden.

export type Slot = {
  key: string;
  /** The section of the page this slot lands in. */
  section: "hero" | "benefits" | "proof" | "offer" | "guarantee" | "faq" | "cta";
  label: string;
  /** What the owner is asked when this slot has no usable value. */
  question: string;
  maxChars: number;
  required: boolean;
};

export const SLOTS: Slot[] = [
  { key: "headline", section: "hero", label: "العنوان", question: "إيه الجملة اللي تفضل في دماغ العميل أول ما يشوف الصفحة؟", maxChars: 70, required: true },
  { key: "subhead", section: "hero", label: "السطر اللي تحت العنوان", question: "إيه اللي بيوضيح العنوان في سطر واحد؟", maxChars: 140, required: true },
  { key: "benefit_1", section: "benefits", label: "الفايدة الأولى", question: "إيه أهم فايدة بياخدها العميل؟", maxChars: 90, required: true },
  { key: "benefit_2", section: "benefits", label: "الفايدة التانية", question: "إيه تاني فايدة؟", maxChars: 90, required: false },
  { key: "benefit_3", section: "benefits", label: "الفايدة التالتة", question: "إيه تالت فايدة؟", maxChars: 90, required: false },
  { key: "proof", section: "proof", label: "الدليل", question: "إيه الدليل اللي عندك (تقييمات، عدد عملاء، نتيجة)؟ من غير رقم مخترع.", maxChars: 160, required: false },
  { key: "offer", section: "offer", label: "العرض", question: "إيه العرض اللي في الصفحة بالظبط؟", maxChars: 160, required: true },
  { key: "price", section: "offer", label: "السعر", question: "السعر كام؟", maxChars: 40, required: true },
  { key: "guarantee", section: "guarantee", label: "الضمان", question: "إيه الضمان أو سياسة الاسترجاع؟", maxChars: 160, required: true },
  { key: "faq_1", section: "faq", label: "سؤال شائع ١", question: "إيه أكتر سؤال بيتسأل؟ وإجابته؟", maxChars: 200, required: false },
  { key: "faq_2", section: "faq", label: "سؤال شائع ٢", question: "إيه تاني أكتر سؤال؟", maxChars: 200, required: false },
  { key: "cta", section: "cta", label: "زر الشراء", question: "إيه الكلام اللي على الزرار؟", maxChars: 40, required: true },
];

/** Text that must never reach the page as markup, whatever the model wrote. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type SlotCheck = {
  ok: boolean;
  values: Record<string, string>;
  /** Slots that failed or were absent, with the question the owner should be asked. */
  missing: Array<{ key: string; label: string; question: string; required: boolean }>;
  errors: string[];
};

/**
 * A slot passes when it is text, not empty, within its length, and free of markup. The
 * length limit is what keeps a template from breaking: a 400-character headline is not a
 * headline, and the page would look broken even though it rendered.
 */
export function checkSlots(input: unknown): SlotCheck {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const values: Record<string, string> = {};
  const missing: SlotCheck["missing"] = [];
  const errors: string[] = [];

  for (const slot of SLOTS) {
    const value = typeof raw[slot.key] === "string" ? (raw[slot.key] as string).trim() : "";
    if (!value) {
      missing.push({ key: slot.key, label: slot.label, question: slot.question, required: slot.required });
      continue;
    }
    if (/[<>]/.test(value)) {
      errors.push(`slot_markup: ${slot.key} فيه < أو > — النص بس، مش كود.`);
      missing.push({ key: slot.key, label: slot.label, question: slot.question, required: slot.required });
      continue;
    }
    if (value.length > slot.maxChars) {
      errors.push(`slot_too_long: ${slot.key} ${value.length} حرف والحد ${slot.maxChars}.`);
      missing.push({ key: slot.key, label: slot.label, question: slot.question, required: slot.required });
      continue;
    }
    values[slot.key] = value;
  }

  const ok = !missing.some((m) => m.required);
  return { ok, values, missing, errors };
}

export type LandingFacts = {
  brandName: string;
  /** The store's own order link. Never a link the model produced. */
  ctaHref: string;
  productName?: string;
  /** A real image from the product's own pages. Never generated, never invented. */
  imageUrl?: string;
  price?: string;
  compareAt?: string;
  bundles?: string[];
  shippingNote?: string;
};

export type RenderedLanding = {
  html: string;
  /** Sections left out because their slots did not pass. */
  omitted: string[];
  questions: string[];
};

/** Slot labels and keys must never be readable on the page: a page is not a form. */
export function visibleSlotLabels(html: string): string[] {
  const text = html.replace(/<[^>]*>/g, " ");
  const hits: string[] = [];
  for (const slot of SLOTS) {
    if (text.includes(slot.label) || new RegExp(`\\b${slot.key}\\b`).test(text)) hits.push(slot.key);
  }
  return hits;
}

/** A FAQ slot is one string; the accordion needs the question and the answer apart. */
function splitFaq(value: string): { q: string; a: string } {
  const at = value.indexOf("؟");
  if (at < 0 || at === value.length - 1) return { q: value, a: "" };
  return { q: value.slice(0, at + 1).trim(), a: value.slice(at + 1).trim() };
}

const section = (cls: string, body: string) => `<section class="${cls}">${body}</section>`;

/**
 * The page, from the template and the checked slots. Every value is escaped here; nothing the
 * model wrote is inserted as markup. A section whose slots are all missing is left out entirely
 * rather than printed as an empty heading, and the page never shows a slot's name.
 */
export function renderLanding(slots: Record<string, string>, facts: LandingFacts, missing: SlotCheck["missing"] = []): RenderedLanding {
  const omitted: string[] = [];
  const need = (sectionName: Slot["section"], keys: string[]): string[] => {
    const present = keys.filter((k) => slots[k]);
    if (present.length === 0) omitted.push(sectionName);
    return present;
  };

  const hero = need("hero", ["headline", "subhead"]);
  const benefits = need("benefits", ["benefit_1", "benefit_2", "benefit_3"]);
  const proof = need("proof", ["proof"]);
  const offer = need("offer", ["offer", "price"]);
  const guarantee = need("guarantee", ["guarantee"]);
  const faq = need("faq", ["faq_1", "faq_2"]);
  const ctaSlot = need("cta", ["cta"]);

  const brand = escapeHtml(facts.brandName);
  const ctaText = slots.cta ? escapeHtml(slots.cta) : "اطلب دلوقتي";
  const href = escapeHtml(facts.ctaHref);
  const button = (wide = false) => `<a class="btn${wide ? " wide" : ""}" href="${href}" rel="nofollow">${ctaText}</a>`;

  const parts: string[] = [];
  parts.push(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(slots.headline || facts.productName || facts.brandName)}</title><style>${CSS}</style></head><body>`);
  parts.push(`<header class="top"><span class="brand">${brand}</span>${facts.shippingNote ? `<span class="ship-top">${escapeHtml(facts.shippingNote)}</span>` : ""}</header>`);

  if (hero.length) {
    parts.push(section("hero", [
      facts.imageUrl ? `<img class="shot" src="${escapeHtml(facts.imageUrl)}" alt="${escapeHtml(facts.productName || facts.brandName)}" loading="eager">` : "",
      `<h1>${escapeHtml(slots.headline ?? "")}</h1>`,
      slots.subhead ? `<p class="sub">${escapeHtml(slots.subhead)}</p>` : "",
      button(),
      `<ul class="badges"><li>الدفع عند الاستلام</li><li>ضمان سنة</li><li>استرجاع ١٤ يوم</li></ul>`,
    ].join("")));
  }

  const priceBits: string[] = [];
  if (facts.price) priceBits.push(`<p class="now">${escapeHtml(facts.price)}</p>`);
  if (facts.compareAt) priceBits.push(`<p class="was">بدل ${escapeHtml(facts.compareAt)}</p>`);
  if (facts.shippingNote) priceBits.push(`<p class="ship">${escapeHtml(facts.shippingNote)}</p>`);
  if (offer.length || priceBits.length) {
    parts.push(section("priceblock", [
      priceBits.join(""),
      slots.offer ? `<p class="offer">${escapeHtml(slots.offer)}</p>` : "",
      (facts.bundles ?? []).length ? `<ul class="bundles">${(facts.bundles ?? []).map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>` : "",
      button(),
    ].join("")));
  }

  if (benefits.length) {
    parts.push(section("benefits", `<h2>ليه الساعة دي؟</h2><div class="cards">${benefits.map((k, i) => `<article class="card"><span class="num">${i + 1}</span><p>${escapeHtml(slots[k] ?? "")}</p></article>`).join("")}</div>${button()}`));
  }

  if (proof.length) parts.push(section("proof", `<p>${escapeHtml(slots.proof ?? "")}</p>${button()}`));
  if (faq.length) {
    const items = faq.map((k) => splitFaq(slots[k] ?? "")).filter((f) => f.q);
    parts.push(section("faq", `<h2>أسئلة بتتسأل كتير</h2>${items.map((f) => `<details><summary>${escapeHtml(f.q)}</summary>${f.a ? `<p>${escapeHtml(f.a)}</p>` : ""}</details>`).join("")}`));
  }
  if (guarantee.length) parts.push(section("guarantee", `<p>${escapeHtml(slots.guarantee ?? "")}</p>${button()}`));

  parts.push(`<footer class="foot">${ctaSlot.length ? button(true) : ""}<p class="small">${brand} · الدفع عند الاستلام · استرجاع خلال ١٤ يوم</p></footer>`);
  parts.push("</body></html>");

  const questions = missing.filter((m) => m.required || m.key.startsWith("benefit") || m.key.startsWith("faq")).map((m) => `${m.label}: ${m.question}`);
  return { html: parts.join(""), omitted, questions };
}

const CSS = `
:root{--ink:#11151b;--muted:#5b6472;--line:#e6e9ef;--soft:#f6f7f9;--accent:#0f766e;--danger:#b91c1c}
*{box-sizing:border-box}
body{margin:0;background:#fff;color:var(--ink);font-family:"Cairo","Tajawal","Segoe UI",Tahoma,system-ui,sans-serif;line-height:1.8;font-size:16px}
.top{display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:#fff;z-index:5}
.brand{font-weight:800;letter-spacing:.2px}
.ship-top{font-size:12px;color:var(--accent);font-weight:700}
section{padding:20px 16px;border-bottom:1px solid var(--line)}
h1{font-size:26px;line-height:1.45;margin:0 0 8px}
h2{font-size:18px;margin:0 0 12px}
.sub{color:var(--muted);margin:0 0 16px}
.shot{width:100%;max-width:520px;border-radius:16px;display:block;margin:0 auto 16px;background:var(--soft)}
.btn{display:block;text-align:center;background:var(--accent);color:#fff;text-decoration:none;padding:15px 22px;border-radius:14px;font-weight:800;font-size:17px;margin-top:16px}
.btn.wide{margin-top:0}
.badges{list-style:none;display:flex;flex-wrap:wrap;gap:8px;padding:0;margin:14px 0 0;font-size:12px;color:var(--muted)}
.badges li{border:1px solid var(--line);border-radius:999px;padding:6px 12px;background:var(--soft)}
.priceblock .now{font-size:34px;font-weight:900;margin:0;color:var(--accent)}
.priceblock .was{margin:0;color:var(--muted);text-decoration:line-through}
.priceblock .ship{margin:6px 0 0;font-weight:700;color:var(--accent)}
.offer{margin:10px 0 0;color:var(--muted)}
.bundles{list-style:none;padding:0;margin:12px 0 0;display:grid;gap:8px}
.bundles li{border:1px dashed var(--accent);border-radius:12px;padding:10px 12px;font-weight:700}
.cards{display:grid;gap:10px}
.card{display:flex;gap:10px;align-items:flex-start;border:1px solid var(--line);border-radius:14px;padding:12px;background:var(--soft)}
.card .num{flex:0 0 26px;height:26px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800}
.card p{margin:0}
.proof p{background:var(--soft);border-radius:14px;padding:14px;margin:0}
details{border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin-bottom:8px}
details summary{cursor:pointer;font-weight:700}
details p{margin:8px 0 0;color:var(--muted)}
.guarantee p{background:var(--soft);border-radius:14px;padding:14px;margin:0}
.foot{padding:20px 16px 28px}
.small{color:var(--muted);font-size:12px;text-align:center;margin:12px 0 0}
@media (min-width:760px){
  body{font-size:17px}
  section{padding:32px 24px;max-width:900px;margin:0 auto}
  .hero{display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:center}
  .hero img{margin:0}
  .hero .btn,.hero .badges{grid-column:1 / -1}
  .cards{grid-template-columns:repeat(3,1fr)}
  .bundles{grid-template-columns:repeat(2,1fr)}
  .top{padding:14px 24px}
  .foot{max-width:900px;margin:0 auto}
}
`;
