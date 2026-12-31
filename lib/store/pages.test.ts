import { describe, expect, it } from "vitest";
import { isStorePageKey, storePageFaqs, storePageText, storePageTitle } from "./pages";

const ctx = { brand: "متجر ساعة", productCount: 2, shipping: { "القاهرة": 0, "الجيزة": 0 }, contact: null };

describe("store pages", () => {
  it("only knows the pages it renders", () => {
    expect(isStorePageKey("about")).toBe(true);
    expect(isStorePageKey("contact")).toBe(true);
    expect(isStorePageKey("checkout")).toBe(false);
  });

  it("writes «من نحن» from the store's own numbers", () => {
    const text = storePageText("about", null, ctx);
    expect(text).toContain("متجر ساعة");
    expect(text).toContain("products");
    expect(text).toContain("shipping is free");
    expect(text).not.toMatch(/سنين خبرة|آلاف العملاء|الأفضل في مصر/);
  });

  it("prefers the merchant's own words when they wrote any", () => {
    expect(storePageText("about", { about: "إحنا متجر صغير في المنصورة." }, ctx)).toBe("إحنا متجر صغير في المنصورة.");
  });

  it("never invents contact details", () => {
    const text = storePageText("contact", null, ctx);
    expect(text).not.toMatch(/01\d{9}/);
    expect(text).toContain("has not published a contact number");
    expect(text).not.toMatch(/لوحة التحكم/);
    const withPhone = storePageText("contact", null, { ...ctx, contact: { phone: "01000000000" } });
    expect(withPhone).toContain("01000000000");
  });

  it("names the pages in the shop's own language", () => {
    expect(storePageTitle("about")).toBe("عن المتجر");
    expect(storePageTitle("contact")).toBe("كلّمينا");
    expect(storePageTitle("faq")).toBe("أسئلة شائعة");
  });
});

describe("the questions page", () => {
  const ctx = { brand: "متجر", productCount: 3, shipping: { "القاهرة": 45, "الجيزة": 0 }, contact: { phone: "01000000000" } };

  it("asks only what the shop can answer from its own numbers", () => {
    const faqs = storePageFaqs(ctx);
    expect(faqs.length).toBeGreaterThan(3);
    const joined = faqs.map((item) => `${item.q} ${item.a}`).join(" ");
    // The shipping table is the answer, so its cheapest paid rate appears in the text.
    expect(joined).toContain("45");
    expect(joined).toContain("01000000000");
  });

  it("does not invent a phone line when the shop published none", () => {
    const faqs = storePageFaqs({ ...ctx, contact: null });
    expect(faqs.some((item) => item.q.includes("أكلمكم"))).toBe(false);
  });
});
