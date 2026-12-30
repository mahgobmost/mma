import { describe, expect, it } from "vitest";
import { isStorePageKey, storePageText, storePageTitle } from "./pages";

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
    expect(text).toContain("منتجين");
    expect(text).toContain("مجاني");
    expect(text).not.toMatch(/سنين خبرة|آلاف العملاء|الأفضل في مصر/);
  });

  it("prefers the merchant's own words when they wrote any", () => {
    expect(storePageText("about", { about: "إحنا متجر صغير في المنصورة." }, ctx)).toBe("إحنا متجر صغير في المنصورة.");
  });

  it("never invents contact details", () => {
    const text = storePageText("contact", null, ctx);
    expect(text).not.toMatch(/01\d{9}/);
    expect(text).toContain("مش ناشر رقم تواصل");
    expect(text).not.toMatch(/لوحة التحكم/);
    const withPhone = storePageText("contact", null, { ...ctx, contact: { phone: "01000000000" } });
    expect(withPhone).toContain("01000000000");
  });

  it("names the pages in Arabic", () => {
    expect(storePageTitle("about")).toBe("من نحن");
    expect(storePageTitle("contact")).toBe("تواصل");
  });
});
