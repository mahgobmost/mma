// الحارس: قراية فشلت مش «مفيش حاجة». الشاشة اللي بتحوّل خطأ لحالة فاضية بتكدب على التاجر.
//
// العطل المقيس: `store_products.tags` لسه ماوصلش على القاعدة، الاستعلام رجع `42703`، وشاشة المنتجات
// قالت «0 منتج» — تاجر بيفتكر إنه فقد كل منتجاته.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const SCREENS = [
  "app/products/page.tsx",
  "app/orders/page.tsx",
  "app/customers/page.tsx",
  "app/returns/page.tsx",
  "app/reviews/page.tsx",
];

describe("فشل القراية بيبان كخطأ", () => {
  for (const file of SCREENS) {
    it(file, () => {
      const src = readFileSync(file, "utf8");
      // الشاشة عندها حالة خطأ للقراية، وبتعرضها.
      expect(src).toMatch(/setState\("error"\)|setError\(|state === "error"|tone="error"/);
    });
  }

  it("شاشة المنتجات بتقول إن القراية فشلت، وبتهرب من العمود الناقص", () => {
    const page = readFileSync("app/products/page.tsx", "utf8");
    expect(page).toContain("مقدرناش نحمّل المنتجات");
    expect(page).toContain("COLUMNS_WITH_TAGS");
    expect(page).toMatch(/does not exist\|42703\|schema cache/);
  });
});
