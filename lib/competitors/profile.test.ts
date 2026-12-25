import { describe, expect, it } from "vitest";
import { profileFromPage } from "./profile";
import type { SiteFacts } from "../analyze/site";

const base: SiteFacts = {
  url: "https://rival.example.com/products/watch",
  title: "Rival | ساعات",
  metaDescription: null,
  lang: "ar",
  headings: ["ساعة"],
  prices: [{ amount: 899, currency: "EGP", quote: "٨٩٩ جنيه" }],
  guarantee: [{ quote: "ضمان سنتين", where: "section" }],
  shipping: [],
  cashOnDelivery: [],
  faq: [],
  trust: [],
  ctas: ["اطلب"],
  footer: [],
  tech: { pixel: true, ga: false, gtm: false, platform: "shopify" },
  wordCount: 90,
  copyLines: ["ساعة أنيقة بسعر مناسب"],
};

describe("profileFromPage", () => {
  const p = profileFromPage(base);
  const byKey = Object.fromEntries(p.fields.map((f) => [f.key, f]));

  it("reads the price as a fact with its sentence", () => {
    expect(byKey.pricing?.certainty).toBe("FACT");
    expect(byKey.pricing?.value).toContain("899");
    expect(byKey.pricing?.quote).toBeTruthy();
  });

  it("says a page with no price is unsure instead of guessing one", () => {
    const noPrice = profileFromPage({ ...base, prices: [] });
    expect(noPrice.unsure.join(" ")).toContain("تسعيره");
    expect(noPrice.fields.find((f) => f.key === "pricing")).toBeUndefined();
  });

  it("treats tracking as an inference about ads, not proof of spend", () => {
    expect(byKey.runs_ads?.certainty).toBe("INFERENCE");
    expect(byKey.runs_ads?.value).toContain("Meta Pixel");
    expect(p.unsure.join(" ")).toContain("ميزانيته الإعلانية");
  });

  it("lists strengths and weaknesses as inferences with a basis", () => {
    expect(byKey.strengths?.certainty).toBe("INFERENCE");
    expect(byKey.weaknesses?.value).toContain("مفيش أسئلة شائعة");
  });
});
