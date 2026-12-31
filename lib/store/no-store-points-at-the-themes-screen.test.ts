// «مفيش متجر» لازم تقول المتجر بيتعمل فين وتمشي التاجر هناك.
//
// الحادثة: تاجر جديد كان في حلقة مقفولة — عايز ينشر محتاج صورة، عايز يرفع صورة محتاج متجر، عايز
// يعمل متجر محتاج ينشر. وكل شاشة كانت بتقوله «مفيش متجر» وتسيبها كده: مفيش زرار، ومفيش مكان.
// المتجر بيتعمل من شاشة «الثيمات» بزرار «اعملي متجرك»، فكل جملة من دول لازم تسمّي المكان، والشاشات
// اللي فيها بانر لازم يبقى فيها الزرار نفسه.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const files = {
  inventory: readFileSync("app/inventory/page.tsx", "utf8"),
  shipping: readFileSync("app/shipping/page.tsx", "utf8"),
  settings: readFileSync("components/store/store-settings.tsx", "utf8"),
  domains: readFileSync("app/domains/page.tsx", "utf8"),
};

describe("جمل «مفيش متجر»", () => {
  for (const [name, source] of Object.entries(files)) {
    it(`${name}: بتسمّي شاشة الثيمات`, () => {
      expect(source).toContain("الثيمات");
    });
  }

  it("والشاشة اللي فيها بانر فيها زرار بيودّي هناك", () => {
    expect(files.shipping).toMatch(/window\.location\.assign\("\/themes"\)/);
  });

  it("ومافيش جملة بتودّي على «الصفحات» عشان تعمل متجر", () => {
    // الصفحات بتنشر صفحة موجودة؛ اللي بيعمل المتجر هي الثيمات.
    expect(files.shipping).not.toMatch(/اعملي الصفحة من «الصفحات» الأول/);
  });
});
