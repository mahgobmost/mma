import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// أي رد مش ناجح على مسار الأوردر لازم يوصل للعميل كجملة، والسلة تفضل زي ما هي.
//
// اللي اتقاس: `POST /api/store/cart-order` رجّع 500 `42703`، والسيرفر بيرجّع رسايل عربي واضحة في كل
// حالة (`bad_phone` · `unknown_field` · …). المشكلة مش في النص — في إن الرد ماوصلش للشاشة.
//
// الحارس بيسأل عن الفعل: فرع `!response.ok` بيعرض جملة، ومابيمسحش السلة، وبيرجّع الزرار شغال.
const cart = readFileSync(join(process.cwd(), "components/store/cart-client.tsx"), "utf8");
const buy = readFileSync(join(process.cwd(), "app/s/[slug]/p/[id]/buy-form.tsx"), "utf8");

describe("الأوردر المرفوض بيقول ليه", () => {
  it("السلة: فرع الفشل بيعرض جملة", () => {
    expect(cart).toMatch(/if \(!response\.ok \|\| data\.ok !== true\)/);
    expect(cart).toMatch(/refusalMessage\(code, String\(data\.message \?\? ""\), "/);
    expect(cart).toContain("setNote(message)");
  });

  it("والسلة مابتتمسحش غير بعد نجاح", () => {
    // `save([])` و`clearPending()` جوه فرع النجاح بس.
    const failedAt = cart.indexOf("if (!response.ok || data.ok !== true)");
    const saveAt = cart.indexOf("save([]);");
    expect(failedAt).toBeGreaterThan(-1);
    expect(saveAt).toBeGreaterThan(failedAt);
  });

  it("والصفحة بتاعة المنتج كمان", () => {
    expect(buy).toMatch(/if \(!res\.ok \|\| !out\.ok\)/);
    expect(buy).toMatch(/humanError\(error\)|out\.message/);
  });
});
