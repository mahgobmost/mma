// الجسم اللي بيتبعت بالحرف: متسعّر فيه `value`، ومش متسعّر **مفيهوش المفتاح خالص**.
//
// The failure this prevents is a number, not a crash: `value: 0` on an unpriced product tells Meta and
// TikTok the shop sells for nothing, and every campaign decision after that is made on the lie.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { addToCartData } from "@/components/store/pixel-payload";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("الجسم بالحرف", () => {
  it("منتج متسعّر: value هو سعر الوحدة", () => {
    expect(JSON.stringify(addToCartData({ productId: "p1", unit: 450, currency: "EGP" }))).toBe(
      '{"content_ids":["p1"],"content_type":"product","currency":"EGP","num_items":1,"value":450}',
    );
  });

  it("منتج سعره مش مسجّل: مفيش value خالص — مش null ومش صفر", () => {
    const data = addToCartData({ productId: "p1", unit: null, currency: "EGP" });
    expect(JSON.stringify(data)).toBe('{"content_ids":["p1"],"content_type":"product","currency":"EGP","num_items":1}');
    expect("value" in data).toBe(false);
  });

  it("سعر مش رقم (NaN) بيتعامل زي المش مسجّل", () => {
    const data = addToCartData({ productId: "p1", unit: Number.NaN, currency: "EGP" });
    expect("value" in data).toBe(false);
  });

  it("صفر مسجّل فعلًا بيفضل صفر — ده رقم حقيقي", () => {
    const data = addToCartData({ productId: "p1", unit: 0, currency: "EGP" });
    expect(data.value).toBe(0);
    expect("value" in data).toBe(true);
  });

  it("العملة بتاعة المتجر، والكمية بتضرب", () => {
    expect(addToCartData({ productId: "p1", unit: 100, currency: "USD", quantity: 3 })).toMatchObject({ currency: "USD", num_items: 3, value: 300 });
  });
});

describe("الزرار بيستخدم الجسم ده، ومفيش صفر مخترع في المسار", () => {
  it("add-to-cart مابيقولش `unit ?? 0`", () => {
    const source = read("components/store/add-to-cart.tsx");
    expect(source).not.toContain("unit ?? 0");
    // الحدث بياخد كود العملة اللي الفلوس بتتدفع بيها، مش عملة العرض اللي الزائر بدّل لها.
    expect(source).toContain("addToCartData({ productId, unit, currency: moneyCode(currency) })");
  });

  it("نفس الجسم بيروح لـMeta ولـTikTok — مش جسمين", () => {
    const track = read("lib/store/track.ts");
    expect(track).toContain('w.fbq("track", event, payload)');
    expect(track).toContain("w.ttq.track(event, payload)");
  });

  it("باقي المتجر على نفس القاعدة (السلة والشراء)", () => {
    expect(read("components/store/cart-client.tsx")).toContain("منتج مش متسعّر مش صفر");
    expect(read("components/store/purchase-once.tsx")).toContain("is not a zero sale");
  });
});
