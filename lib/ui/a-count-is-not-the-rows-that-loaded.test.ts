// الحارس: عدّاد الشاشة = عدد القاعدة، مش عدد الصفوف اللي النداء جابه.
//
// العطل المقيس: `/products` قال «200 منتج» والقاعدة 1000، و`/collections` قالت «١٠ منتج» والقاعدة ٥٠،
// و`/carts` «200 سلة»، و`/notifications` «100 إشعار»، و`/coupons` «100 كوبون»، و`/domains` «50 دومين»،
// و`/customers` «500 عميل». كلها سقف النداء اللي اتقال على إنه الإجمالي — قص صامت.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

/** الشاشات اللي فيها عدّاد، والملف اللي بتحسب منه. */
const SCREENS = [
  "app/products/page.tsx",
  "app/collections/page.tsx",
  "app/customers/page.tsx",
  "app/carts/page.tsx",
  "app/notifications/page.tsx",
  "app/coupons/page.tsx",
  "app/domains/page.tsx",
];

describe("العدّ من القاعدة", () => {
  it("كل شاشة فيها عدّاد بتطلب `count: exact`", () => {
    const missing = SCREENS.filter((file) => !readFileSync(file, "utf8").includes('count: "exact"'));
    expect(missing).toEqual([]);
  });

  it("والعدّاد بيفرّق بين «معروض» و«الإجمالي»", () => {
    const offenders = SCREENS.filter((file) => {
      const text = readFileSync(file, "utf8");
      // لازم الشاشة تعرف الفرق: إما كلمة «معروض»، أو `total`، أو عدّ من مجموعة (collections).
      return !/معروض|total/.test(text);
    });
    expect(offenders).toEqual([]);
  });

  it("مفيش بادج بيعدّ الصفوف لوحده على إنها الإجمالي", () => {
    const offenders: string[] = [];
    for (const file of SCREENS) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, index) => {
        if (!/<Badge|title=\{`/.test(line)) return;
        // `${rows.length}` / `${carts.length}` كإجمالي — من غير «من» ولا total
        const bare = /\$\{\s*(rows|carts|orders|customers|list)\.length\s*\}\s*(منتج|سلة|إشعار|كوبون|دومين|عميل|أوردر)/.test(line);
        if (bare) offenders.push(`${file}:${index + 1} ${line.trim().slice(0, 80)}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
