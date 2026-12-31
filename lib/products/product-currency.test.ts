// منتج جديد كان بيترفض من القاعدة بسبب العملة، والتاجر يقرا بانر عن بياناته.
//
// `store_products_currency_check` شرطه `^[A-Z]{3}$`. الشاشة كانت بتبعت `currency: null` في الإنشاء،
// والراوت بيحط فولباك «ج.م» — مش 3 حروف لاتينية، فالإدخال بيترفض ويرجع 400. في التعديل الصف بيبعت
// العملة المخزّنة (EGP) فبيعدّي، وده اللي خلّى العيب يبان في «منتج جديد» بس.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_CURRENCY, isValidCurrency } from "@/lib/store/store-options";

const form = readFileSync(join(process.cwd(), "app/products/product-form.tsx"), "utf8");
const page = readFileSync(join(process.cwd(), "app/products/page.tsx"), "utf8");
const CHECK = /^[A-Z]{3}$/;

describe("عملة المنتج الجديد", () => {
  it("الشرط اللي القاعدة بتفرضه، والكود اللي بيعدّيه", () => {
    expect(CHECK.test(DEFAULT_CURRENCY)).toBe(true);
    expect(isValidCurrency(DEFAULT_CURRENCY)).toBe(true);
    // The fallback the route used to write is not a currency this column accepts.
    expect(CHECK.test("ج.م")).toBe(false);
    expect(isValidCurrency("ج.م")).toBe(false);
  });

  it("الفورم مابيبعتش عملة فاضية ولا نص مش 3 حروف", () => {
    expect(form).not.toContain("currency: product?.currency ?? null");
    expect(form).toContain("isValidCurrency(storeCurrency");
    expect(form).toContain("DEFAULT_CURRENCY");
    // Whatever it sends passes the column's own check.
    for (const code of [DEFAULT_CURRENCY, "SAR", "AED"]) expect(CHECK.test(code)).toBe(true);
  });

  it("الشاشة بتقرا عملة المتجر من صفحة المتجر وبتوصّلها للفورم", () => {
    expect(page).toContain("readStoreOptions");
    expect(page).toContain("storeCurrency={storeCurrency}");
    expect(page).toContain('.from("landing_pages")');
  });
});
