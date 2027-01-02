// التاجر بيحوّل المتجر لدولار في `/settings`، الشاشة تقول «اتحفظت»، والمتجر يعرض «ج.م» على كل سعر.
// المصدرين: الإعداد بيكتب `landing_pages.body.options.currency`، والمتجر كان بياخد عملة المنتج بس
// (`product.currency ?? "EGP"`) — والمنتج عملته فاضية، فكل حاجة ترجع جنيه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { shopCurrency } from "./money";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("عملة المتجر", () => {
  it("اللي التاجر حفظه بيكسب، وبعده عملة المنتج، وبعدهم الجنيه", () => {
    expect(shopCurrency("USD", "EGP")).toBe("USD");
    expect(shopCurrency(null, "SAR")).toBe("SAR");
    expect(shopCurrency("", null)).toBe("EGP");
    expect(shopCurrency(undefined, undefined)).toBe("EGP");
    expect(shopCurrency(" usd ", null)).toBe("USD");
  });

  it("والمتجر بيقرا العملة من نفس مكان الإعدادات", () => {
    const page = read("app/s/[slug]/page.tsx");
    // العملة بقت من إعدادات الصف اللي الصفحة قارياها أصلًا + كوكي الزائر: مفيش قراية داتا زيادة.
    expect(page).toContain("displayFor(store.body?.options)");
    expect(page).toContain("pricing.money");
    // والرف بيستقبلها، مش بيفترض الجنيه.
    expect(page).toContain("currency={shopMoney}");
    expect(read("components/store/shelf.tsx")).toContain("shopMoney(currency, product.currency)");
  });
});
