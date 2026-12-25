import { describe, expect, it } from "vitest";
import { extractInputFields, vocabularyFrom, type FieldDef } from "./inputs";
import type { SiteFacts } from "../analyze/site";

const facts: SiteFacts = {
  url: "https://store.example.com/products/TULTRA26",
  title: "XTStores | ساعات ذكية بشياكة",
  metaDescription: "ساعة T Ultra بتصميم عصري وسعر ٦٩٩ جنيه",
  lang: "ar",
  headings: ["ساعة T Ultra"],
  prices: [{ amount: 699, currency: "EGP", quote: "٦٩٩ جنيه" }],
  guarantee: [{ quote: "ضمان سنة كاملة", where: "section" }],
  shipping: [{ quote: "شحن مجاني لجميع المحافظات", where: "banner" }],
  cashOnDelivery: [{ quote: "الدفع عند الاستلام", where: "banner" }],
  faq: [{ quote: "هل الشحن متاح لكل المحافظات؟", where: "faq" }],
  trust: [{ quote: "أكثر من 10,000 عميل", where: "banner" }],
  ctas: ["اطلب الآن"],
  footer: [{ quote: "تابعنا على instagram.com/xt.stores", where: "footer" }],
  tech: { pixel: false, ga: false, gtm: false, platform: "shopify" },
  wordCount: 120,
  copyLines: ["شحن مجاني لجميع المحافظات", "الدفع عند الاستلام", "استبدال واسترجاع خلال 14 يوم", "شحن مجاني"],
};

const defs: FieldDef[] = [
  { section_key: "company", field_key: "brand_name", missing_question: "إيه الاسم؟" },
  { section_key: "company", field_key: "country", missing_question: "الشركة في أي بلد؟" },
  { section_key: "company", field_key: "social", missing_question: "إيه حسابات السوشيال؟" },
  { section_key: "company", field_key: "legal_name", missing_question: "الاسم القانوني إيه؟" },
  { section_key: "audience", field_key: "vocabulary", missing_question: "إيه المفردات؟" },
  { section_key: "audience", field_key: "persona", missing_question: "مين العميل؟" },
  { section_key: "offers", field_key: "offers", missing_question: "إيه العروض؟" },
];

describe("extractInputFields", () => {
  const out = extractInputFields(facts, defs, "ساعة T Ultra");

  it("fills a field the page states, as a FACT with the sentence", () => {
    const country = out.find((p) => p.field === "company.country");
    expect(country?.tag).toBe("FACT");
    expect(country?.value).toBe("مصر");
    expect(country?.quote).toBeTruthy();
    expect(country?.sourceUrl).toBe(facts.url);
  });

  it("fills social from the footer link it found", () => {
    const social = out.find((p) => p.field === "company.social");
    expect(social?.tag).toBe("FACT");
    expect(social?.value).toContain("instagram.com");
  });

  it("names the gap with the question instead of leaving it blank", () => {
    const legal = out.find((p) => p.field === "company.legal_name");
    expect(legal?.tag).toBe("MISSING");
    expect(legal?.missingReason).toContain("الاسم القانوني");
    const persona = out.find((p) => p.field === "audience.persona");
    expect(persona?.tag).toBe("MISSING");
  });

  it("gives every definition exactly one row", () => {
    expect(out).toHaveLength(defs.length);
    expect(new Set(out.map((p) => p.field)).size).toBe(defs.length);
  });
});

describe("vocabularyFrom", () => {
  it("keeps words that repeat and drops the short ones", () => {
    const vocab = vocabularyFrom(["شحن مجاني", "شحن سريع", "في البيت"]);
    expect(vocab).toContain("شحن");
    expect(vocab).not.toContain("في");
  });
});
