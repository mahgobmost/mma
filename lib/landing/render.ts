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
};

export type RenderedLanding = {
  html: string;
  /** Sections left out because their slots did not pass. */
  omitted: string[];
  questions: string[];
};

const section = (body: string) => `<section class="block">${body}</section>`;

/**
 * The page, from the template and the checked slots. Every value is escaped here; nothing
 * the model wrote is inserted as markup. A section whose slots are all missing is left out
 * and named, so the page is never broken and never pretends to have content it lacks.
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
  const cta = need("cta", ["cta"]);

  const brand = escapeHtml(facts.brandName);
  const ctaText = slots.cta ? escapeHtml(slots.cta) : "اطلب دلوقتي";
  const href = escapeHtml(facts.ctaHref);

  const parts: string[] = [];
  parts.push(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(slots.headline || facts.productName || facts.brandName)}</title><style>${CSS}</style></head><body>`);
  parts.push(`<header class="top"><span class="brand">${brand}</span></header>`);
  if (hero.length) {
    parts.push(section(`<h1>${escapeHtml(slots.headline || "")}</h1>${slots.subhead ? `<p class="sub">${escapeHtml(slots.subhead)}</p>` : ""}<a class="btn" href="${href}">${ctaText}</a>`));
  }
  if (benefits.length) parts.push(section(`<ul class="benefits">${benefits.map((k) => `<li>${escapeHtml(slots[k] ?? "")}</li>`).join("")}</ul>`));
  if (proof.length) parts.push(section(`<p class="proof">${escapeHtml(slots.proof ?? "")}</p>`));
  if (offer.length) {
    parts.push(section(`<div class="offer"><p>${escapeHtml(slots.offer ?? "")}</p><p class="price">${escapeHtml(slots.price ?? "")}</p></div><a class="btn" href="${href}">${ctaText}</a>`));
  }
  if (guarantee.length) parts.push(section(`<p class="guarantee">${escapeHtml(slots.guarantee ?? "")}</p>`));
  if (faq.length) parts.push(section(`<dl class="faq">${faq.map((k) => `<dt>${escapeHtml(slots[k] ?? "")}</dt>`).join("")}</dl>`));
  parts.push(`<footer class="foot"><a class="btn wide" href="${href}">${ctaText}</a><p class="small">الدفع عند الاستلام · ${brand}</p></footer>`);
  parts.push("</body></html>");

  const questions = missing.filter((m) => m.required || m.key.startsWith("benefit") || m.key.startsWith("faq")).map((m) => `${m.label}: ${m.question}`);
  return { html: parts.join(""), omitted, questions };
}

const CSS = `
:root{--ink:#12161c;--muted:#5a6472;--line:#e5e8ee;--accent:#12161c}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,"Segoe UI",Tahoma,sans-serif;color:var(--ink);background:#fff;line-height:1.7}
.top{padding:16px 20px;border-bottom:1px solid var(--line)}.brand{font-weight:700}
.block{padding:24px 20px;border-bottom:1px solid var(--line)}
h1{font-size:28px;margin:0 0 8px}.sub{color:var(--muted);margin:0 0 16px}
.benefits{list-style:none;padding:0;margin:0;display:grid;gap:10px}
.benefits li{padding:12px;border:1px solid var(--line);border-radius:12px}
.proof{background:#f7f8fa;border-radius:12px;padding:14px}
.offer{display:flex;justify-content:space-between;align-items:center;gap:12px}.price{font-weight:700;font-size:20px}
.btn{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;padding:14px 22px;border-radius:12px;font-weight:700;margin-top:14px}
.btn.wide{display:block;text-align:center}
.faq dt{font-weight:600;margin-top:12px}.foot{padding:24px 20px}.small{color:var(--muted);font-size:13px;text-align:center;margin-top:10px}
`;
