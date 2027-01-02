// السلة على أي خطوة لازم تعرض حاجة.
//
// العطل اللي الملف ده بيمنعه: مسودة محفوظة على خطوة ٣ (التأكيد) و`quote` لسه مارجعش أو فشل → كارت
// التأكيد مش بيترسم، وكارت السلة مخفي لأن الخطوة ٣، وكارت البيانات مخفي → **صفحة بيضا**: لا منتجات،
// لا إجمالي، لا رسالة. العميل بيفتكر سلته ضاعت.
//
// الحارس بيسأل القاعدة نفسها (دالة نقية) وبيتأكد إن الكروت التلاتة بتستخدمها، مش `step` الخام.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cartLinesVisible, confirmReady, shownStep } from "../../../../components/store/cart-client";

const source = readFileSync(join(process.cwd(), "components/store/cart-client.tsx"), "utf8");

describe("السلة مابتفرغش", () => {
  it("كل خطوة × كل حالة عرض سعر: فيه كارت واحد ظاهر على الأقل", () => {
    const blank: string[] = [];
    for (const step of [1, 2, 3]) {
      for (const confirmShown of [true, false]) {
        const shown = shownStep(step, confirmShown);
        const lines = cartLinesVisible(shown, 2); // سلة فيها منتجين
        const details = shown === 2;
        const confirm = shown === 3 && confirmShown;
        if (!lines && !details && !confirm) blank.push(`step ${step} · quote ${confirmShown}`);
      }
    }
    expect(blank).toEqual([]);
  });

  it("خطوة ٣ بلا عرض سعر بترجع لخطوة السلة", () => {
    expect(shownStep(3, false)).toBe(1);
    expect(shownStep(3, true)).toBe(3);
    expect(shownStep(2, false)).toBe(2);
    expect(shownStep(1, false)).toBe(1);
  });

  it("الكروت التلاتة بتقرا الخطوة المحسوبة، مش `step` الخام", () => {
    expect(source).toContain("cartLinesVisible(shown, priced.length)");
    expect(source).toContain("display: shown === 2");
    expect(source).toContain("display: shown === 3");
    expect(source).not.toContain("cartLinesVisible(step, priced.length)");
    expect(source).not.toContain('display: step === 3 ? "block"');
  });

  it("`confirmReady` بيرفض التأكيد من غير سطور ولا عرض سعر", () => {
    expect(confirmReady(0, true)).toBe(false);
    expect(confirmReady(2, false)).toBe(false);
    expect(confirmReady(2, true)).toBe(true);
  });
});
