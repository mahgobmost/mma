import { describe, expect, it } from "vitest";
import { buildLandingPrompt, checkCampaignAgreement, parseSlots, type Campaign } from "./build";

const campaign: Campaign = {
  // Concrete wording instead of «تصميم عصري» and «ابعتي رسالة»: both are on the cliché list the copy
  // guard enforces, so a fixture that carries them cannot also assert a clean page. The guard itself is
  // untouched — the fixture is what was wrong.
  promise: "ساعات ذكية بخامة ستانلس وأسعار واضحة وعروض على القطع",
  hooks: ["ليه تدفعي كتييير؟"],
  offerTerms: [],
  openConflicts: ["الشحن"],
};

const slots: Record<string, string> = {
  headline: "ساعة T Ultra — ساعات ذكية بخامة ستانلس وأسعار واضحة وعروض على القطع",
  subhead: "بـ٦٩٩ بدل ١٣٠٠",
  benefit_1: "خامة ستانلس",
  benefit_2: "دفع عند الاستلام",
  benefit_3: "استرجاع ١٤ يوم",
  offer: "العرض شغال",
  price: "٦٩٩ بدل ١٣٠٠",
  cta: "اطلبيها دلوقتي",
};

describe("buildLandingPrompt", () => {
  it("names every slot and carries the campaign promise", () => {
    const { system, prompt } = buildLandingPrompt(campaign, "ساعة T Ultra");
    expect(system).toContain("headline");
    expect(system).toContain("faq_2");
    expect(prompt).toContain(campaign.promise);
  });
});

describe("parseSlots", () => {
  it("keeps known keys and drops unknown ones", () => {
    const parsed = parseSlots(`تمام:\n${JSON.stringify({ ...slots, made_up: "x" })}\nبالتوفيق`);
    expect(parsed?.headline).toContain("T Ultra");
    expect(parsed?.made_up).toBeUndefined();
  });

  it("returns null when there is no JSON", () => {
    expect(parseSlots("مفيش JSON هنا")).toBeNull();
  });
});

describe("checkCampaignAgreement", () => {
  it("passes a page that carries the promise and only sourced numbers", () => {
    const result = checkCampaignAgreement(slots, campaign);
    expect(result.promiseMatch).toBe(true);
    expect(result.violations).toEqual([]);
    expect(result.conflicts).toEqual([]);
  });

  it("flags a page that dropped the promise", () => {
    const result = checkCampaignAgreement({ ...slots, headline: "ساعة حلوة", subhead: "بـ٦٩٩" }, campaign);
    expect(result.promiseMatch).toBe(false);
    expect(result.violations.join(" ")).toContain("وعد_الكامبين_مش_على_الصفحة");
  });

  it("flags a percentage discount, and leaves free shipping alone because the owner settled it", () => {
    const result = checkCampaignAgreement({ ...slots, benefit_2: "شحن مجاني لكل المحافظات", benefit_3: "خصم ٥٠٪" }, campaign);
    expect(result.violations.join(" ")).toContain("نسبة_خصم");
    expect(result.violations.join(" ")).not.toContain("شحن");
    expect(result.conflicts).toEqual([]);
  });
});
