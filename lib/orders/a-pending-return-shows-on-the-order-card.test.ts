// المرتجع اللي لسه مااتردّش لازم يبان على كارت الأوردر نفسه.
//
// العطل المقيس على `qa.r6.1231`: أوردر #2 عنده مرتجع 260 حالته «وصل المخزن»، والكارت كان بيقول
// «المبلغ المحصّل 260» وبس — مفيش أي سطر بيقول إن 260 مستنية ترجع. نفس العطل اللي اتصلّح في تقرير
// المبيعات، على مستوى الكارت: الرقم موجود في القاعدة وغايب عن الشاشة اللي بيتاخد فيها القرار.
//
// والقاعدة اللي بيلتزم بها: تعريف واحد (`pendingRefundRows`) — التقرير والكارت بيقراوا منه، والمبلغ
// المعلّق **مش خصم**: لسه مااتردّش.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pendingRefundRows } from "../reports/sales-refunds";

const page = readFileSync(join(process.cwd(), "app/orders/[id]/page.tsx"), "utf8");

describe("«مستني رد مبلغ» على كارت الأوردر", () => {
  it("مرتجع وصل ولسه مااتردّش = عدد ومبلغ", () => {
    expect(pendingRefundRows([{ amount: 260, status: "received" }])).toEqual({ count: 1, amount: 260, unmeasured: 0 });
  });

  it("اللي اترد مايتعدّش معلّق", () => {
    expect(pendingRefundRows([{ amount: 390, status: "refunded" }])).toEqual({ count: 0, amount: 0, unmeasured: 0 });
  });

  it("مبلغ غائب بيتعدّ، مش صفر", () => {
    const rows = pendingRefundRows([{ amount: null, status: "approved" }]);
    expect(rows.count).toBe(1);
    expect(rows.amount).toBe(0);
    expect(rows.unmeasured).toBe(1);
  });

  it("الكارت بيقرا من نفس التعريف، وبسطر بيقول إنه مش متخصوم", () => {
    expect(page).toMatch(/import \{ pendingRefundForOrder/);
    expect(page).toContain("مستني رد مبلغ");
    expect(page).toContain("لسه ماتخصمش من المحصّل — لسه مااتردّش");
    expect(page).toMatch(/pendingHere && pendingHere\.count > 0/);
    // وبيقرا كل حالات المرتجع، مش المردود بس — وإلا المعلّق مايبانش أصلًا.
    expect(page).toMatch(/\.select\("id,amount,status"\)/);
  });
});

// الحالة ممكن تيجي من مكانين، والكارت لازم يقول الحقيقة في الاتنين:
// صف مرتجع لسه مااتردّش، أو `payment_status='refund_pending'` على الأوردر نفسه من غير أي صف.
// العطل المقيس على `qa.r6.1231`: أوردر 140 ج.م حالته «في انتظار الاسترداد» ومفيش له مرتجع — الكارت
// كان بيقول «المبلغ المحصّل» وبس، والتاجر مايعرفش إن 140 مستنية ترجع.
describe("الحالة من صف أو من الأوردر نفسه", () => {
  it("refund_pending من غير صف: سطر واحد، والمبلغ من المحصّل وإلا الإجمالي", async () => {
    const { pendingRefundForOrder } = await import("../reports/sales-refunds");
    expect(pendingRefundForOrder({ paymentStatus: "refund_pending", collected: null, total: 140, returns: [] })).toEqual({
      count: 1,
      amount: 140,
      unmeasured: 0,
      withoutRow: 1,
    });
    expect(pendingRefundForOrder({ paymentStatus: "refund_pending", collected: 120, total: 140, returns: [] }).amount).toBe(120);
  });

  it("مفيش مبلغ ولا إجمالي: بيتعدّ «من غير مبلغ»، مش صفر", async () => {
    const { pendingRefundForOrder } = await import("../reports/sales-refunds");
    const pending = pendingRefundForOrder({ paymentStatus: "refund_pending", collected: null, total: null, returns: [] });
    expect(pending.count).toBe(1);
    expect(pending.amount).toBe(0);
    expect(pending.unmeasured).toBe(1);
  });

  it("صف مرتجع موجود: الصف هو المصدر، ومايتعدّش مرتين", async () => {
    const { pendingRefundForOrder } = await import("../reports/sales-refunds");
    const pending = pendingRefundForOrder({ paymentStatus: "refund_pending", collected: 140, total: 140, returns: [{ amount: 260, status: "received" }] });
    expect(pending.count).toBe(1);
    expect(pending.amount).toBe(260);
    expect(pending.withoutRow).toBe(0);
  });

  it("مدفوع خلاص: مفيش سطر", async () => {
    const { pendingRefundForOrder } = await import("../reports/sales-refunds");
    expect(pendingRefundForOrder({ paymentStatus: "paid", collected: 260, total: 260, returns: [] }).count).toBe(0);
  });

  it("الكارت بيقرا من الدالة دي وبيقول إن الحالة من غير صف", () => {
    expect(page).toMatch(/pendingRefundForOrder\(/);
    expect(page).toContain("أوردر مستني استرداد من غير صف مرتجع");
  });
});
