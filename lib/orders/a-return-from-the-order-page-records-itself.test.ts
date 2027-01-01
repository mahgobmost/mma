// «تم الإرجاع» من صفحة الأوردر لازم تسجّل المرتجع، والصنف لازم يبقى صنف الأوردر.
//
// العيب اللي اتقاس: أوردر اتحوّل `returned` و`refund_pending`، و`/returns` بتقول «٠ مرتجع» و`store_returns`
// فاضي — فالتاجر لازم يعمل خطوة تانية في شاشة تانية، ولو نسي الأوردر يقعد «في انتظار الاسترداد» للأبد.
// والعيب التاني: خانة «الصنف» كانت بتعرض كتالوج المتجر كله، فأوردر من صفحة هبوط (منتجه مش في الكتالوج)
// اتسجل على صنف تاني — مخزون صنف بيزيد وصنف بيقل، والاتنين غلط.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const status = readFileSync(join(root, "app/api/orders/status/route.ts"), "utf8");
const page = readFileSync(join(root, "app/returns/page.tsx"), "utf8");

describe("الحالة اللي بتحوّل فلوس لازم تسجّل المرتجع", () => {
  it("«تم الإرجاع» بتفتح صف في store_returns", () => {
    expect(status).toContain('.from("store_returns")');
    expect(status).toMatch(/patch\.status === "returned"/);
    // الصف بيتكتب كطلب، مش كاسترداد: مفيش مبلغ بيتحوّل في مسار الحالة.
    expect(status).toContain('reason: "other"');
  });

  it("وبتاخد بنود الأوردر نفسه", () => {
    expect(status).toContain('.from("landing_order_items")');
    expect(status).toContain("store_return_items");
  });

  it("وماتكتبش مرتجع تاني على أوردر عنده مرتجع مفتوح", () => {
    expect(status).toContain('.in("status", ["requested", "approved", "received", "refund_pending"])');
  });
});

describe("الصنف من الأوردر مش من الكتالوج", () => {
  it("قايمة الصنف بتتبني على الأوردر المختار", () => {
    // الحارس بيدوّر على القرار نفسه: القايمة مربوطة بـ`picked`. رجوعها لكتالوج خام بيفشل هنا.
    expect(page).toMatch(/picked\s*\n?\s*\?\s*\(picked\.items \?\? \[\]\)/);
  });

  it("والكتالوج بيبقى للاختيار اليدوي بس (من غير أوردر)", () => {
    expect(page).toContain(": products.map((product) => ({ value: product.id, label: product.name }))");
  });
});
