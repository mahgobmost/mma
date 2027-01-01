// The landing order prices its shipping from the live table, not from a copy of yesterday.
//
// The page carries the rates it was published with. A merchant who changes a rate and does not republish
// kept charging the old number to every customer who came through the landing form, while the store's own
// checkout charged the new one — the same shop, two prices. The visitor cannot read the table, so the
// function over it answers, and the page's copy stays the fallback for a database without the function.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/landing/order/route.ts"), "utf8");

describe("the landing order's shipping", () => {
  it("reads the live rates with their source", () => {
    expect(source).toContain("liveRatesWithSource(");
    expect(source.indexOf("liveRatesWithSource(")).toBeLessThan(source.indexOf("recordedRate("));
  });

  it("answers with where the price came from, and whether the page disagreed", () => {
    expect(source).toContain("shippingSource: liveRatesForShop.source");
    expect(source).toContain("shippingChanged:");
  });

  it("still refuses a governorate nobody priced", () => {
    // القرار بقى في دالة واحدة (lib/store/no-rate-is-two-different-things.ts): جدول فاضي = «لسه محددش
    // سعر شحن»، ومحافظة مش في جدول فيه أسعار = «مش بنوصّل». الرفض نفسه لسه موجود بنفس الحالة.
    expect(source).toContain("rateRefusal(governorate");
    expect(source).toContain("code: refusal.code");
  });
});
