// Filling the brand brain from the brand's own site.
//
// The brain is the source every stage reads, and an empty brain is why the outputs read
// generic: 93 fields, 16 sections, nothing in them. This module turns one page audit into
// proposals for the fields the page can actually support.
//
// Two rules decide everything here:
//   1. Every value carries the sentence it came from and the page it came from. No quote, no
//      value — that is the difference between filling the brain and inventing it.
//   2. A field the page cannot answer is left MISSING and named. A guessed persona is worse
//      than an empty one, because every stage downstream would build on it.
import type { SiteAudit } from "../analyze/site";

export type ProposalTag = "FACT" | "INFERENCE" | "MISSING";

export type BrandProposal = {
  /** `section.field`, the key the brain stores. */
  field: string;
  /** What to write. Empty on MISSING. */
  value: string;
  tag: ProposalTag;
  /** The page the value came from. Empty on MISSING. */
  sourceUrl: string | null;
  /** The sentence on the page that says it. Empty on MISSING. */
  quote: string | null;
  /** Why it is missing, in the owner's words. Empty when filled. */
  missingReason: string | null;
};

export type FillResult = {
  proposals: BrandProposal[];
  filled: number;
  missing: number;
  /** filled / (filled + missing), rounded. */
  percent: number;
};

const NOT_ON_PAGE = "مش موجود في المصدر";

/** The brand name as the page states it: the first segment of the title, or the host. */
export function brandNameFrom(title: string | null, url: string): string {
  const clean = String(title ?? "").trim();
  if (clean) {
    const first = clean.split(/\s*[|•—–-]\s*/)[0]?.trim();
    if (first && first.length >= 2) return first;
  }
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

const dedupe = (values: string[]): string[] => {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = String(raw ?? "").trim();
    if (!value) continue;
    const key = value.replace(/\s+/g, " ").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
};

/**
 * Turn one audit into brain proposals.
 *
 * `productName` is what the owner typed; when it is empty the page's own title is used, which
 * is a FACT about the page, not a claim about the catalogue.
 */
export function fillPlanFromAudit(audit: SiteAudit, productName?: string): FillResult {
  const facts = audit.facts;
  const url = facts.url;
  const proposals: BrandProposal[] = [];
  const add = (field: string, value: string, tag: ProposalTag, quote: string | null) => {
    const text = String(value ?? "").trim();
    if (!text) return;
    proposals.push({ field, value: text, tag, sourceUrl: url, quote, missingReason: null });
  };
  const missing = (field: string, reason = NOT_ON_PAGE) => {
    proposals.push({ field, value: "", tag: "MISSING", sourceUrl: null, quote: null, missingReason: reason });
  };

  // company — the page states these about itself.
  const brand = brandNameFrom(facts.title, url);
  if (brand) add("company.brand_name", brand, "FACT", facts.title ?? null);
  else missing("company.brand_name");
  // The page itself is the evidence for its own address: the quote is what the page calls itself.
  add("company.website", url, "FACT", facts.title ?? url);
  // A meta description is a sales line, not a category. Calling it one put a whole sentence into
  // the field and then into every search query built from it.
  missing("company.category", "الصفحة مفيهاش تصنيف صريح — الوصف التسويقي مش تصنيف");

  // Products: name and the price the page shows. Cost, SKU and return cost are never on a page.
  const firstPrice = facts.prices[0];
  const name = String(productName ?? "").trim() || brand;
  if (name && firstPrice) {
    add(
      "products.products",
      JSON.stringify({ name, price: `${firstPrice.amount} ${firstPrice.currency}` }),
      "FACT",
      firstPrice.quote,
    );
  } else if (name) {
    add("products.products", JSON.stringify({ name }), "FACT", facts.title ?? null);
    missing("products.products.cost", "التكلفة مش موجودة على صفحة عامة");
  } else {
    missing("products.products");
  }

  // Money and fulfilment: only what the page says, with the sentence.
  if (facts.cashOnDelivery.length) {
    add("market.payment_reality", "الدفع عند الاستلام متاح (COD)", "FACT", facts.cashOnDelivery[0]!.quote);
  } else {
    missing("market.payment_reality", "الصفحة مش بتقول طريقة الدفع");
  }
  if (facts.shipping.length) {
    add("market.logistics_reality", facts.shipping[0]!.quote, "FACT", facts.shipping[0]!.quote);
  } else {
    missing("market.logistics_reality", "الصفحة مش بتقول الشحن ولا مدته");
  }
  if (facts.guarantee.length) {
    add("offers.guarantees", facts.guarantee.map((g) => g.quote).join(" · "), "FACT", facts.guarantee[0]!.quote);
  } else {
    missing("offers.guarantees", "مفيش ضمان مكتوب على الصفحة");
  }

  // Trust and voice: the page's own words, quoted.
  const trustQuotes = dedupe([...facts.trust, ...facts.guarantee, ...facts.shipping, ...facts.cashOnDelivery].map((e) => e.quote));
  if (trustQuotes.length) add("audience.trust_signals", trustQuotes.slice(0, 6).join(" · "), "FACT", trustQuotes[0]!);
  else missing("audience.trust_signals");

  const copyLines = dedupe(facts.copyLines).slice(0, 8);
  if (copyLines.length) {
    add("audience.language", copyLines.join(" · "), "FACT", copyLines[0]!);
    add("messaging.tone", toneFrom(copyLines), "INFERENCE", copyLines[0]!);
  } else {
    missing("audience.language", "الصفحة مفيهاش كوبي كفاية (ممكن تكون بتترندر بالجافاسكريبت)");
    missing("messaging.tone");
  }

  // What a page cannot answer, named rather than guessed.
  for (const field of [
    "audience.persona",
    "audience.segments",
    "audience.jtbd",
    "audience.pains",
    "audience.desires",
    "audience.objections",
    "audience.triggers",
    "market.trends",
    "market.demand",
    "market.search_intent",
    "competitors.competitors",
    "strategy.positioning",
    "strategy.unique_mechanism",
  ]) {
    missing(field, "محتاج بحث سوق أو بيانات من المالك — مش على الصفحة");
  }
  if (!facts.faq.length) missing("audience.objections", "الصفحة مفيهاش أسئلة شائعة (FAQ) نستخرج منها الاعتراضات");

  const filled = proposals.filter((p) => p.tag !== "MISSING").length;
  const missingCount = proposals.length - filled;
  const total = proposals.length;
  return {
    proposals,
    filled,
    missing: missingCount,
    percent: total ? Math.round((filled / total) * 100) : 0,
  };
}

/** Tone from the page's own copy: short imperatives read as direct, long sentences as soft. */
export function toneFrom(lines: string[]): string {
  const text = lines.join(" ");
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const average = words.length / Math.max(1, lines.length);
  const exclamations = (text.match(/[!١!]/g) ?? []).length;
  // Arabic has no \b: a word boundary there matches nothing, so the words are counted as they are.
  const imperatives = (text.match(/(اطلب|خدي|اشتر|احصل|اطلبي|جرب|كلمنا|تواصل)/g) ?? []).length;
  const parts: string[] = [];
  parts.push(average <= 12 ? "جمل قصيرة ومباشرة" : "جمل طويلة ووصفية");
  if (imperatives >= 2) parts.push("فيه نداء مباشر للشراء");
  if (exclamations >= 2) parts.push("نبرة متحمسة");
  return parts.join(" · ");
}
