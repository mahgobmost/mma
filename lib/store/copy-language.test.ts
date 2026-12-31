// The pages a shop writes for itself speak the shop's language.
//
// The about and contact pages are generated when the merchant has not written her own words, and they
// were generated in English: «We ship to every governorate we serve…», «The shop has not published a
// contact number online.» — on a shop whose every other line is Arabic. A shopper reads that as a shop
// that was put together from two products. These are the defaults, so they are checked here, where a
// new default cannot slip in.
import { describe, expect, it } from "vitest";
import { storePageFaqs, storePageText, storePageTitle } from "./pages";

const ctx = {
  brand: "متجر النور",
  productCount: 12,
  shipping: { القاهرة: 45, الجيزة: 55 } as Record<string, number>,
  contact: { phone: "01000000000", whatsapp: "01000000000" },
};

const NO_CONTACT = { ...ctx, contact: {} };
const FREE = { ...ctx, shipping: { القاهرة: 0, الجيزة: 0 } as Record<string, number> };

/** Latin words that are allowed inside the Arabic: nothing, in these defaults. */
function latinWords(text: string): string[] {
  return text.match(/[A-Za-z]{2,}/g) ?? [];
}

describe("the shop's own pages are Arabic", () => {
  it("writes the about page in Arabic, with its own numbers", () => {
    for (const context of [ctx, FREE]) {
      const text = storePageText("about", null, context);
      expect(latinWords(text)).toEqual([]);
      expect(text).toContain(context.brand);
    }
    expect(storePageText("about", null, ctx)).toContain("12");
  });

  it("writes the contact page in Arabic, and says plainly when there is no number", () => {
    const withNumber = storePageText("contact", null, ctx);
    expect(latinWords(withNumber)).toEqual([]);
    expect(withNumber).toContain("01000000000");
    const without = storePageText("contact", null, NO_CONTACT);
    expect(latinWords(without)).toEqual([]);
    // The shopper is told the shop has not published one — not that the dashboard is empty.
    expect(without).toContain("لسه مانشرش رقم");
  });

  it("keeps the merchant's own words when she wrote them", () => {
    expect(storePageText("about", { about: "كلامها هي" }, ctx)).toBe("كلامها هي");
  });

  it("titles and questions are Arabic too", () => {
    expect(latinWords(storePageTitle("about"))).toEqual([]);
    for (const item of storePageFaqs(ctx)) {
      expect(latinWords(`${item.q} ${item.a}`), item.q).toEqual([]);
    }
  });
});
