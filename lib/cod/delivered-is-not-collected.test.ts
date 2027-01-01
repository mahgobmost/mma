// صف على الحي: status="delivered" · payment_status="unpaid" · cod_collected=null — والداشبورد كان
// بيقوله «متحصّل 414» وهو لسه في الشارع. كل شغلنا دفع عند الاستلام، يعني كل أوردر متسلّم كان بيتحسب
// فلوس في الإيد وهو مع المندوب.
import { describe, expect, it } from "vitest";
import { isPaid, paidAmountOf, paidRevenue, withCourierRevenue } from "./revenue";

const row = { status: "delivered", total: 414, payment_status: "unpaid", collected: null };

describe("التسليم مش التحصيل", () => {
  it("متسلّم وغير مدفوع: متحصّل صفر، ومع المندوب الإجمالي", () => {
    expect(isPaid({ payment_status: "unpaid" })).toBe(false);
    expect(paidAmountOf(row)).toBeNull();
    expect(paidRevenue([row]).value).toBeNull();
    expect(withCourierRevenue([row]).value).toBe(414);
    expect(withCourierRevenue([row]).orders).toBe(1);
  });

  it("ومدفوع: متحصّل، ومش مع المندوب", () => {
    const paid = { ...row, payment_status: "paid" };
    expect(paidAmountOf(paid)).toBe(414);
    expect(paidRevenue([paid]).value).toBe(414);
    expect(withCourierRevenue([paid]).value).toBeNull();
  });

  it("والمبلغ المسجّل وقت التحصيل بيكسب الإجمالي", () => {
    expect(paidAmountOf({ ...row, payment_status: "paid", collected: 400 })).toBe(400);
  });

  it("والداشبورد بياخد الحالة من الحقل، والملاحظة بتسمّي التلاتة", () => {
    const dashboard = require("node:fs").readFileSync("app/dashboard/page.tsx", "utf8") as string;
    expect(dashboard).toContain("payment_status");
    expect(dashboard).toContain("withCourierRevenue");
    expect(dashboard).toContain("مع المندوب");
    // مفيش عدّاد تحصيل بيتحسب من الحالة لوحدها.
    expect(dashboard).not.toContain("if (!isCollectedStatus(order.status)) return sum;");
  });
});
