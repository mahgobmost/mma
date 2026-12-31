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

  it("حالة الدفع في التصدير بتتحسب بالصافي", () => {
    expect(list).toContain("مردود جزئيًا");
    expect(list).toContain("roundMoney(total - refunded)");
  });
});
