// «الفلوس اللي دخلت» و«الصافي» على أوردر اترد بالكامل: 390 دخلت و390 رجعت، يعني الصافي **٠**.
//
// العطل اللي بيحرسه: لما حالة الدفع بقت `refunded`، `collectedAmountOf` بترجّع `null` (مفيش دليل على
// تحصيل)، فالصافي طلع «مش معروف» بدل صفر، وكارت الأوردر كتب «الصافي اللي فضل: مش معروف» على أوردر
// فلوسه معروفة بالجنيه. الفلوس اللي دخلت حقيقة **قبل** الاسترداد، ومابتختفيش لما الاسترداد يتسجل.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { moneyInAmountOf, moneyInRevenue, netCollected } from "./revenue";

const refunded = { status: "refunded", total: 390, collected: 390, payment_status: "refunded" };

describe("أوردر اترد بعد ما اتحصّل", () => {
  it("المبلغ اللي دخل بيفضل معروف بعد الاسترداد", () => {
    expect(moneyInAmountOf(refunded)).toBe(390);
    const sum = moneyInRevenue([refunded]);
    expect(sum.value).toBe(390);
    expect(sum.unmeasured).toBe(0);
  });

  it("الصافي ٠ — مش «مش معروف»", () => {
    const net = netCollected([refunded], [{ amount: 390 }]);
    expect(net.collected).toBe(390);
    expect(net.refunded).toBe(390);
    expect(net.net).toBe(0);
  });

  it("المبلغ اللي مااتسجّلش يفضل مجهول، ويتعدّ لوحده", () => {
    const unknown = { status: "refunded", total: null, collected: null, payment_status: "refunded" };
    expect(moneyInAmountOf(unknown)).toBeNull();
    expect(moneyInRevenue([unknown]).unmeasured).toBe(1);
    expect(netCollected([unknown], []).collected).toBeNull();
  });
});

describe("الشاشات بتقرا من التعريف الواحد", () => {
  const root = process.cwd();
  const route = readFileSync(join(root, "app/api/reports/sales/route.ts"), "utf8");
  const orderPage = readFileSync(join(root, "app/orders/[id]/page.tsx"), "utf8");

  it("«الفلوس اللي دخلت» في تقرير البيع من `moneyInRevenue`", () => {
    expect(route).toMatch(/const collected = moneyInRevenue\(rows\);/);
    expect(route).not.toMatch(/const collected = collectedRevenue\(rows\);/);
  });

  it("كارت الأوردر بيحسب المحصّل بـ`moneyInAmountOf`", () => {
    expect(orderPage).toMatch(/moneyInAmountOf\(/);
    expect(orderPage).not.toMatch(/collectedHere = collectedAmountOf\(/);
  });
});
