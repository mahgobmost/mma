// «الفلوس اللي دخلت» = اللي **اتكتب** إنه دخل (`cod_collected`). مش الإجمالي، ومش الحالة.
//
// العطل المقيس على `qa.r6.1231`: أوردر 140 ج.م اتسجل `refund_pending` من غير أي تحصيل، فظهر في عمود
// «الفلوس اللي دخلت» بـ140 (لأن الكود كان بيسقط على الإجمالي لما الحالة تقول «دخل»). أوردر مااتحصّلش
// دخل في رقم اسمه «دخلت» — وده غلط في اتجاهين: الرقم أعلى من الحقيقة، والتاجر بيفتكر فلوس في إيده.
//
// والقاعدة اللي بيلتزم بها: الحالة اللي وصلت بعد التحصيل (`refunded` · `refund_pending`) مابتشيلش
// الفلوس من العمود — الفلوس دخلت ورجعت، فبتفضل 390 والصافي صفر. اللي بيتغيّر هو **مصدر الرقم**:
// المبلغ المسجّل، مش الإجمالي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { moneyInAmountOf, moneyInRevenue } from "./revenue";

const pendingNoCash = { status: "new", payment_status: "refund_pending", total: 140, collected: null };
const refundedWithCash = { status: "delivered", payment_status: "refunded", total: 390, collected: 390 };

describe("دخل = المسجّل", () => {
  it("أوردر refund_pending من غير تحصيل = مبلغ غير معروف، مش إجماليه", () => {
    expect(moneyInAmountOf(pendingNoCash)).toBeNull();
    const sum = moneyInRevenue([pendingNoCash]);
    expect(sum.value).toBeNull();
    expect(sum.unmeasured).toBe(1);
    expect(sum.count).toBe(0);
  });

  it("أوردر اتحصّل واترد بيفضل في العمود بمبلغه", () => {
    expect(moneyInAmountOf(refundedWithCash)).toBe(390);
    expect(moneyInRevenue([refundedWithCash]).value).toBe(390);
  });

  it("الاتنين مع بعض: 390 داخل، و140 مش معروف", () => {
    const sum = moneyInRevenue([refundedWithCash, pendingNoCash]);
    expect(sum.value).toBe(390);
    expect(sum.count).toBe(1);
    expect(sum.unmeasured).toBe(1);
  });
});

describe("الشاشات بتقرا من التعريف ده", () => {
  const root = process.cwd();
  const route = readFileSync(join(root, "app/api/reports/sales/route.ts"), "utf8");
  const page = readFileSync(join(root, "app/reports/sales/page.tsx"), "utf8");
  const board = readFileSync(join(root, "app/dashboard/page.tsx"), "utf8");
  const orderPage = readFileSync(join(root, "app/orders/[id]/page.tsx"), "utf8");

  it("تقرير المبيعات بيعدّ اللي من غير مبلغ ويقول عدده", () => {
    expect(route).toMatch(/const collected = moneyInRevenue\(rows\);/);
    expect(route).toMatch(/deliveredUnmeasured: collected\.unmeasured/);
    expect(page).toContain("أوردر حالته «دخل» ومفيش مبلغ مسجّل — مش داخل في الرقم");
  });

  it("الداشبورد وكارت الأوردر على نفس التعريف", () => {
    expect(board).toMatch(/moneyInRevenue\(/);
    expect(board).not.toMatch(/const paid = paidRevenue\(/);
    expect(orderPage).toMatch(/moneyInAmountOf\(/);
    expect(orderPage).not.toMatch(/collectedAmountOf\(/);
  });
});

// نفس الرقم في كل مكان على الشاشة: «دخلت 650» و«الصافي 260» — مش «دخلت 650» وتحتها «صافي 400».
// العطل: الداشبورد كان بيطبع الكارت من التعريف الضيّق والصافي من التعريف اللي بيسقط على الإجمالي،
// فطلع رقمين لنفس الحقيقة (اتقاس على `qa.r6.1231`: 650 فوق و400 تحت، والصح 260).
describe("الصافي من نفس رقم «دخلت»", () => {
  const root = process.cwd();

  it("الداشبورد بيحسب الصافي من `paid` (الضيّق) مش من `money.collected`", () => {
    const board = readFileSync(join(root, "app/dashboard/page.tsx"), "utf8");
    expect(board).toMatch(/const net = paid\.value === null/);
    expect(board).not.toMatch(/money\.collected === null \? null : Math\.max/);
  });

  it("كارت العميل بيقرا من `moneyInRevenue`", () => {
    const stats = readFileSync(join(root, "lib/orders/customer-stats.ts"), "utf8");
    expect(stats).toMatch(/moneyInRevenue\(/);
    expect(stats).not.toMatch(/netCollected\(/);
  });
});
