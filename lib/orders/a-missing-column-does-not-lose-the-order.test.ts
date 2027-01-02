import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// العمود اللي الكود بيكتبه لسه مش على القاعدة = الأوردر كله بيسقط.
//
// المقيس على الحي: `POST /api/store/cart-order` → 500 `42703: column "idempotency_key" of relation
// "landing_orders" does not exist`. الشيك أوت حسب صح (269.4) وبعدين الأوردر ماتسجلش. القاعدة والريبو
// ماشيين بسرعتين، والكود مايصحّش يعتمد على إنهم متزامنين.
//
// القاعدة: عمود ناقص بيرجّع الأوردر للكتابة **بلا أعمدة مفتاح التكرار**، وبيسجل بصوت عالي — الأوردر
// بيتسجل، والحماية بتقل مؤقتًا، واللي بيصلّح بيلاقي السبب في اللوج.
const source = readFileSync(join(process.cwd(), "lib/orders/place-call.ts"), "utf8");

describe("عمود ناقص مايضيّعش أوردر", () => {
  it("42703 (عمود مش موجود) بيتعامل معاه", () => {
    expect(source).toContain("MISSING_COLUMN");
    expect(source).toContain('"42703"');
  });

  it("وبيعيد الكتابة بلا أعمدة مفتاح التكرار", () => {
    expect(source).toMatch(/startsWith\("idempotency_"\)/);
    expect(source).toMatch(/delete bare\[key\]/);
  });

  it("وبيسجل السبب بصوت عالي مش بيسكت", () => {
    expect(source).toContain("idempotency columns are not on the database yet");
  });
});
