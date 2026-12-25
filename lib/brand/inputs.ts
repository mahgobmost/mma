// The input fields of the brain, one rule per field, and an honest gap for the rest.
//
// The owner's rule for this pass: a field a page can support is filled with the sentence that
// supports it and tagged FACT; a field the page cannot support is not left blank — it is
// recorded as missing, with the question that would fill it. No field is guessed.
import type { SiteFacts } from "../analyze/site";
import type { BrandProposal } from "./autofill";

export type FieldDef = { section_key: string; field_key: string; missing_question: string };

const first = (values: Array<{ quote: string }> | undefined): string | null => (values && values.length ? values[0]!.quote : null);

const COUNTRY_WORDS: Array<{ match: RegExp; value: string }> = [
  { match: /مصر|جميع المحافظات|القاهرة|الجيزة|الإسكندرية/, value: "مصر" },
  { match: /السعودية|الرياض|جدة|الدمام/, value: "السعودية" },
  { match: /الإمارات|دبي|أبوظبي|ابوظبي/, value: "الإمارات" },
  { match: /الكويت/, value: "الكويت" },
  { match: /قطر|الدوحة/, value: "قطر" },
];

const SOCIAL_HOSTS = ["instagram.com", "facebook.com", "tiktok.com", "x.com", "twitter.com", "youtube.com", "snapchat.com", "wa.me"];

function lineWith(facts: SiteFacts, pattern: RegExp): string | null {
  const pool = [...facts.copyLines, ...facts.headings, ...facts.footer.map((f) => f.quote), facts.metaDescription ?? ""];
  for (const line of pool) {
    const text = String(line ?? "");
    if (text && pattern.test(text)) return text;
  }
  return null;
}

function socialLine(facts: SiteFacts): string | null {
  const pool = [...facts.footer.map((f) => f.quote), ...facts.copyLines];
  for (const line of pool) {
    const text = String(line ?? "");
    if (SOCIAL_HOSTS.some((host) => text.includes(host))) return text;
  }
  return null;
}

/** Words that repeat in the page's own copy: the vocabulary it actually sells in. */
export function vocabularyFrom(lines: string[], limit = 8): string | null {
  const stop = new Set(["في", "من", "على", "مع", "اللي", "إلى", "عن", "كل", "ده", "دي", "أو", "و", "بس", "هو", "هي", "ما", "لا", "أن", "إن"]);
  const counts = new Map<string, number>();
  for (const line of lines) {
    for (const raw of String(line ?? "").split(/[\s،.,:!؟?"'()\-]+/)) {
      const word = raw.trim();
      if (word.length < 3 || stop.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  const top = [...counts.entries()].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([w]) => w);
  return top.length ? top.join(" · ") : null;
}

/**
 * Extract the input fields this page supports, and name the ones it does not.
 *
 * `defs` is the whole input side of the brain; a field with no rule here still gets a row, as
 * MISSING with its own question, so the page never shows a silent blank.
 */
export function extractInputFields(facts: SiteFacts, defs: FieldDef[], productName?: string): BrandProposal[] {
  const url = facts.url;
  const out: BrandProposal[] = [];
  const fact = (field: string, value: string, quote: string) => {
    const text = String(value ?? "").trim();
    if (!text) return false;
    out.push({ field, value: text, tag: "FACT", sourceUrl: url, quote, missingReason: null });
    return true;
  };
  const infer = (field: string, value: string, quote: string) => {
    const text = String(value ?? "").trim();
    if (!text) return false;
    out.push({ field, value: text, tag: "INFERENCE", sourceUrl: url, quote, missingReason: null });
    return true;
  };

  const copy = facts.copyLines.slice(0, 20);
  const price = facts.prices[0];

  const rules: Record<string, () => boolean> = {
    "company.brand_name": () => fact("company.brand_name", String(facts.title ?? "").split(/\s*[|•—–-]\s*/)[0] ?? "", facts.title ?? ""),
    "company.website": () => fact("company.website", url, facts.title ?? url),
    "company.country": () => {
      const hit = COUNTRY_WORDS.map((c) => ({ c, line: lineWith(facts, c.match) })).find((x) => x.line);
      return hit ? fact("company.country", hit.c.value, hit.line!) : false;
    },
    "company.social": () => {
      const line = socialLine(facts);
      return line ? fact("company.social", line, line) : false;
    },
    "company.business_model": () => {
      const cod = first(facts.cashOnDelivery);
      if (cod && price) return fact("company.business_model", `بيع مباشر للعميل بسعر معلن (${price.amount} ${price.currency}) مع الدفع عند الاستلام`, cod);
      if (cod) return fact("company.business_model", "بيع مباشر للعميل مع الدفع عند الاستلام", cod);
      return false;
    },
    "company.market_type": () => {
      if (!price) return false;
      return infer("company.market_type", "B2C — سعر معلن للعميل النهائي على الصفحة", price.quote);
    },
    "market.payment_reality": () => {
      const cod = first(facts.cashOnDelivery);
      return cod ? fact("market.payment_reality", "الدفع عند الاستلام متاح (COD)", cod) : false;
    },
    "market.logistics_reality": () => {
      const ship = first(facts.shipping);
      return ship ? fact("market.logistics_reality", ship, ship) : false;
    },
    "offers.guarantees": () => {
      const g = first(facts.guarantee);
      return g ? fact("offers.guarantees", facts.guarantee.map((x) => x.quote).join(" · "), g) : false;
    },
    "offers.offers": () => {
      if (!price) return false;
      const name = String(productName ?? "").trim();
      return fact("offers.offers", `${name ? `${name} — ` : ""}السعر المعلن ${price.amount} ${price.currency}`, price.quote);
    },
    "offers.bundles": () => {
      const line = lineWith(facts, /طقم|عرض|باكدج|اتنين|٢ \+ ١|2 \+ 1|باقة/);
      return line ? fact("offers.bundles", line, line) : false;
    },
    "products.products": () => {
      if (!price) return false;
      const name = String(productName ?? "").trim() || String(facts.title ?? "").split(/\s*[|•—–-]\s*/)[0] || "";
      if (!name) return false;
      return fact("products.products", JSON.stringify({ name, price: `${price.amount} ${price.currency}` }), price.quote);
    },
    "audience.trust_signals": () => {
      const quotes = [...facts.trust, ...facts.guarantee, ...facts.shipping].map((e) => e.quote);
      const line = quotes[0];
      return line ? fact("audience.trust_signals", quotes.slice(0, 6).join(" · "), line) : false;
    },
    "audience.language": () => {
      const line = copy[0];
      return line ? fact("audience.language", copy.slice(0, 8).join(" · "), line) : false;
    },
    "audience.vocabulary": () => {
      const vocab = vocabularyFrom(copy);
      return vocab ? fact("audience.vocabulary", vocab, copy[0] ?? vocab) : false;
    },
    "audience.objections": () => {
      const q = first(facts.faq);
      return q ? fact("audience.objections", facts.faq.map((f) => f.quote).slice(0, 8).join(" · "), q) : false;
    },
    "messaging.core_message": () => {
      const line = String(facts.metaDescription ?? "").trim();
      return line ? fact("messaging.core_message", line, line) : false;
    },
    "messaging.tone": () => {
      const line = copy[0];
      if (!line) return false;
      const words = copy.join(" ").split(/\s+/).filter(Boolean);
      const average = words.length / Math.max(1, copy.length);
      return infer("messaging.tone", average <= 12 ? "جمل قصيرة ومباشرة" : "جمل طويلة ووصفية", line);
    },
  };

  for (const def of defs) {
    const key = `${def.section_key}.${def.field_key}`;
    const rule = rules[key];
    const filled = rule ? rule() : false;
    if (filled) continue;
    out.push({
      field: key,
      value: "",
      tag: "MISSING",
      sourceUrl: null,
      quote: null,
      missingReason: `مش في صفحته — محتاج: ${def.missing_question}`,
    });
  }

  return out;
}
