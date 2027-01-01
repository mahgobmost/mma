// رقم واحد لكل شاشة. كارت العميل كان بيحسب الصافي بنفسه وينسى المرتجعات: «محصّل فعليًا 798» فوق جدول
// بيقول «مردود للعميل 399» في كل صف، والصافي الحقيقي صفر — والداشبورد بيقول صفر على نفس الأوردرات.
// الحارس ده بيقارن الاتنين على نفس البيانات: أي اختلاف = أحمر.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { netCollected } from "@/lib/cod/revenue";
import { customerStats } from "./customer-stats";

const root = process.cwd();
const page = readFileSync(join(root, "app/customers/[phone]/page.tsx"), "utf8");

/** نفس الأوردرين اللي على الشاشة: اتسلّموا، اتحصّل 399 من كل واحد، ورجع 399 لكل واحد. */
const ORDERS = [
  { status: "delivered", total: 399, collected: 399, payment_status: "paid" },
  { status: "delivered", total: 399, collected: 399, payment_status: "paid" },
];

describe("الصافي رقم واحد في كل الشاشات", () => {
  it("المرتجع بيتخصم — والكارت بيطلع نفس رقم الداشبورد", () => {
    const refunds = [{ amount: 399 }, { amount: 399 }];
    const dashboard = netCollected(ORDERS, refunds);
    const card = customerStats(ORDERS, refunds);
    expect(dashboard.refunded).toBe(798);
    expect(dashboard.net).toBe(0);
    expect(card.refunded).toBe(798);
    expect(card.collected).toBe(dashboard.net);
    expect(card.collectedGross).toBe(dashboard.collected);
  });

  it("مرتجع واحد بيرجع نص المبلغ مش صفر", () => {
    const dashboard = netCollected(ORDERS, [{ amount: 399 }]);
    const card = customerStats(ORDERS, [{ amount: 399 }]);
    expect(card.collected).toBe(399);
    expect(card.collected).toBe(dashboard.net);
  });

  it("مبلغ المرتجع اللي بيرجع كنص بيتحسب فلوس مش صفر", () => {
    // `numeric` بيرجع نص على بعض القراءات. `Number.isFinite("399")` غلط، فالمبلغ كان بيتجاهل.
    const card = customerStats(ORDERS, [{ amount: "399" as unknown as number }]);
    expect(card.refunded).toBe(399);
    expect(card.collected).toBe(399);
  });

  it("الكارت بيمر على الدالة المشتركة وبيدخل المرتجعات في حسابها", () => {
    expect(page).toContain("customerStats(orders, refunds)");
    expect(page).toMatch(/useMemo\(\(\) => customerStats\(orders, refunds\), \[orders, refunds\]\)/);
    // ومفيش نسخة تانية من الحساب جوه الشاشة.
    expect(page).not.toMatch(/collected \+= collectedAmountOf/);
  });
});
