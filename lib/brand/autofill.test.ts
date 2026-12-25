// Filling the brain from a page: what it may fill, and what it must leave empty.
import { describe, expect, it } from "vitest";
import { brandNameFrom, fillPlanFromAudit, toneFrom } from "./autofill";
import type { SiteAudit } from "../analyze/site";

const audit = (over: Partial<SiteAudit["facts"]> = {}): SiteAudit => ({
  facts: {
    url: "https://xtstores.online/",
    title: "XTStores | ساعات ذكية بشياكة وتصميم عصري",
    metaDescription: "ساعات ذكية أنيقة بأسعار مناسبة",
    lang: "ar",
    headings: ["ساعة T Ultra"],
    prices: [{ amount: 699, currency: "جنيه", quote: "ساعة T Ultra بـ٦٩٩ جنيه" }],
    guarantee: [{ quote: "ضمان سنة ضد عيوب الصناعة", where: "قسم الضمان" }],
    shipping: [{ quote: "الشحن مجاني لكل المحافظات", where: "الفوتر" }],
    cashOnDelivery: [{ quote: "الدفع عند الاستلام متاح", where: "الفوتر" }],
    faq: [],
    trust: [{ quote: "أكثر من ١٠٠٠ عميل", where: "الرئيسية" }],
    ctas: ["اطلب الآن"],
    footer: [],
    tech: { pixel: false, ga: false, gtm: false, platform: "salla" },
    wordCount: 46,
    copyLines: ["خدي ساعتك دلوقتي", "اطلبيها والدفع عند الاستلام"],
    ...over,
  },
  findings: [],
  unavailable: ["تكلفة المنتج"],
  needsModel: [],
});

describe("the brand name comes from the page, not from a guess", () => {
  it("takes the first segment of the title", () => {
    expect(brandNameFrom("XTStores | ساعات ذكية", "https://xtstores.online/")).toBe("XTStores");
  });

  it("falls back to the host when the page has no title", () => {
    expect(brandNameFrom(null, "https://www.xtstores.online/")).toBe("xtstores.online");
  });
});

describe("what the page supports is proposed with its quote", () => {
  const plan = fillPlanFromAudit(audit(), "ساعة T Ultra");
  const byField = new Map(plan.proposals.map((p) => [p.field, p]));

  it("fills the name, the site and the price it shows", () => {
    expect(byField.get("company.brand_name")?.value).toBe("XTStores");
    expect(byField.get("company.website")?.value).toBe("https://xtstores.online/");
    expect(byField.get("products.products")?.value).toContain("699");
  });

  it("tags a page statement FACT and carries the sentence it came from", () => {
    const cod = byField.get("market.payment_reality");
    expect(cod?.tag).toBe("FACT");
    expect(cod?.quote).toContain("الدفع عند الاستلام");
    expect(cod?.sourceUrl).toBe("https://xtstores.online/");
  });

  it("marks tone as an inference and shows what it was inferred from", () => {
    const tone = byField.get("messaging.tone");
    expect(tone?.tag).toBe("INFERENCE");
    expect(tone?.quote).toBeTruthy();
  });

  it("never proposes a value with no quote", () => {
    for (const proposal of plan.proposals.filter((p) => p.tag !== "MISSING")) {
      expect(Boolean(proposal.quote)).toBe(true);
      expect(Boolean(proposal.sourceUrl)).toBe(true);
    }
  });
});

describe("what the page cannot support stays empty and is named", () => {
  const plan = fillPlanFromAudit(audit());
  const byField = new Map(plan.proposals.map((p) => [p.field, p]));

  it("leaves the persona, the pains and the competitors missing", () => {
    for (const field of ["audience.persona", "audience.pains", "competitors.competitors", "market.trends"]) {
      expect(byField.get(field)?.tag).toBe("MISSING");
      expect(byField.get(field)?.value).toBe("");
      expect(byField.get(field)?.missingReason).toBeTruthy();
    }
  });

  it("says why payment is missing when the page is silent about it", () => {
    const silent = fillPlanFromAudit(audit({ cashOnDelivery: [] }));
    const cod = silent.proposals.find((p) => p.field === "market.payment_reality");
    expect(cod?.tag).toBe("MISSING");
    expect(cod?.missingReason).toContain("طريقة الدفع");
  });

  it("reports a completion share it can defend", () => {
    expect(plan.percent).toBeGreaterThan(0);
    expect(plan.percent).toBeLessThan(100);
    expect(plan.filled + plan.missing).toBe(plan.proposals.length);
  });
});

describe("tone is read from the copy, not invented", () => {
  it("calls short imperatives direct", () => {
    expect(toneFrom(["اطلب الآن", "خدي ساعتك دلوقتي", "كلمنا على واتساب"])).toContain("نداء مباشر");
  });

  it("returns nothing when there is no copy to read", () => {
    expect(toneFrom([])).toBe("");
  });
});
