// A price ladder built on a number nobody charges.
//
// The decisions screen averaged `price` out of the brand brain's products section — and that field is a
// suggestion the owner wrote while filling the brain, not a selling price. Two suggestions of 699 and 1,299
// averaged 999, and the ladder, the top ad cost and the break-even were all computed on 999. The ladder now
// starts from what the catalogue actually sells at, and says so when the catalogue has no price at all.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/decisions/page.tsx"), "utf8");

describe("سلّم السعر", () => {
  it("مابياخدش السعر من اقتراحات البراند برين", () => {
    expect(source).not.toContain('avg("price")');
  });

  it("بياخد سعر البيع من الكتالوج", () => {
    expect(source).toContain('.from("store_products").select("price,sale_price,displayed_price,active")');
    expect(source).toContain("shownPrice");
    expect(source).toContain("const catalogPrice = selling.length ?");
  });

  it("من غير أسعار في الكتالوج، بيقول مفيش — مش بيخترع متوسط", () => {
    expect(source).toContain("مفيش أسعار مسجّلة في الكتالوج");
  });

  it("اللي بيتحسب من البراند برين هو التكلفة والشحن والمرتجع بس", () => {
    expect(source).toContain('cost: avg("cost"), shipping: avg("shipping"), return_cost: avg("return_cost")');
  });
});
