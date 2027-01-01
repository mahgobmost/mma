// المتجر عرض ٣ عملات في صفحة واحدة: الهيرو «199 ج.م»، الكروت «$ 250»، والفوتر «الأسعار بالجنيه المصري».
// الجملة الأخيرة مش شكل، دي كلام للعميل عن فلوسه — والتاجر اللي بيبيع بالدولار بيبقى كذب صريح.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { currencyNote, egp, shopCurrency } from "./money";

const root = process.cwd();
const storeFiles = () => readdirSync(join(root, "components/store")).filter((name) => name.endsWith(".tsx") && !name.includes(".test."));

describe("المتجر بيتكلم بعملة واحدة", () => {
  it("الفوتر مابيقولش «بالجنيه المصري» على متجر بالدولار", () => {
    expect(currencyNote("USD")).not.toContain("الجنيه");
    expect(currencyNote("EGP")).toContain("الجنيه");
    expect(currencyNote("SAR")).toContain("الريال");
  });

  it("ومفيش نص عملة ثابت في أي مكوّن متجر", () => {
    const hard = storeFiles().filter((name) => readFileSync(join(root, "components/store", name), "utf8").includes("بالجنيه المصري"));
    expect(hard).toEqual([]);
  });

  it("والفوتر بيبني الجملة من الإعداد", () => {
    expect(readFileSync(join(root, "components/store/shell.tsx"), "utf8")).toContain("currencyNote(currency)");
  });

  it("وكل egp في مكوّنات المتجر بياخد عملة، مش بيرجع للجنيه في السكوت", () => {
    const naked: string[] = [];
    for (const name of storeFiles()) {
      const text = readFileSync(join(root, "components/store", name), "utf8");
      for (const match of text.matchAll(/egp\(([^()]*)\)/g)) {
        const args = match[1] ?? "";
        if (!args.includes(",")) naked.push(`${name}: egp(${args})`);
      }
    }
    expect(naked).toEqual([]);
  });

  it("والرمز بيتغير مع العملة", () => {
    expect(egp(250, "USD")).toContain("$");
    expect(egp(250, "USD")).not.toContain("ج.م");
    expect(egp(250, "EGP")).not.toContain("$");
  });

  it("وإعداد المتجر بيغلب عملة المنتج", () => {
    expect(shopCurrency("USD", "EGP")).toBe("USD");
    expect(shopCurrency(null, "SAR")).toBe("SAR");
    expect(shopCurrency(null, null)).toBe("EGP");
  });
});
