// One order, one truth about its money — on every screen.
//
// The dashboard netted refunds off, the export did not, and the orders list said «تم الدفع» on a row whose
// money had returned. The fix is not one screen at a time: each place that prints a payment state has to
// know what came back.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const list = readFileSync(join(process.cwd(), "app/orders/page.tsx"), "utf8");
const order = readFileSync(join(process.cwd(), "app/orders/[id]/page.tsx"), "utf8");
const returns = readFileSync(join(process.cwd(), "app/returns/page.tsx"), "utf8");

describe("الفلوس اللي رجعت بتتقال في كل شاشة", () => {
  it("صف الأوردر في القايمة بيعرض المردود", () => {
    expect(list).toContain("refundedByOrder");
    expect(list).toContain('.eq("status", "refunded")');
    expect(list).toContain("مردود {amountCell(cameBack)}");
  });

  it("صفحة الأوردر فيها سطر الاسترداد والصافي", () => {
    expect(order).toContain("مردود للعميل");
    expect(order).toContain("الصافي اللي فضل");
    expect(order).toContain("paymentStateWithRefunds");
  });

  it("حالة الدفع في التصدير بتتحسب بالصافي، بنفس الدالة بتاعة صفحة الأوردر", () => {
    // ملف التصدير بقى بيتولّد على السيرفر: نفس القاعدة، في `app/api/orders/export`.
    const exported = readFileSync(join(process.cwd(), "app/api/orders/export/route.ts"), "utf8");
    expect(exported).toContain("paymentStateWithRefunds(");
    expect(order).toContain("paymentStateWithRefunds(");
    // الصافي بقى «محصّل − مردود» زي `0324` والتقرير، مش «إجمالي − مردود» — الإجمالي قيمة طلبات.
    expect(exported).toContain("roundMoney(collected - refunded)");
  });
});

describe("الفلوس بتتقال بالرقم، مش بفعل مبهم", () => {
  it("رد المبلغ بيكتب المبلغ في التوست", () => {
    // «اتسجلت الخطوة.» فوق رد 399 بيقول إن حاجة حصلت، مش إن 399 خرجت من المتجر.
    expect(returns).toContain("اتسجل رد مبلغ ${egp(refund)}");
    expect(returns).not.toContain('"اتسجلت الخطوة."');
  });

  it("«مش متسجل» بيقول اللي بيحصل في التقارير، مش إن فيه فلوس ضايعة", () => {
    // الحارس ده قديم وكان مثبّت على جملة وصفت سلوك `0341` («التقارير بتحسب إجمالي الأوردر»). بعد `p55`/`p58`
    // الرقم المش متسجل مابيدخلش «دخلت» والصائفي «مش معروف» — فالجملة القديمة بقت كذب، والحارس يتحدّث
    // للحقيقة الجديدة بدل ما يتشال.
    expect(order).toContain("مش داخل في «الفلوس اللي دخلت»");
    expect(order).toContain("وإلا الرقم يفضل «مش معروف» في التقارير");
    expect(order).not.toContain("التقارير بتحسب إجمالي الأوردر");
  });
});
