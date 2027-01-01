// `POST /api/store/cart-order` رجّع 500 و`23514` مرتين، والأوردر ماتسجّلش. `23514` = قيد CHECK بيرفض
// الصف — والرسالة اللي وصلت محدش فيها اسم القيد، فالتشخيص كان تخمين. القاعدة: أي رفض من عيلة 23 يطبع
// اسم القيد بالحرف في السجل.
import { describe, expect, it } from "vitest";
import { placeFailure } from "./place";

const refusal = (message: string, code = "23514") =>
  placeFailure({ data: null, error: { code, message, details: null, hint: null } });

describe("الصف المرفوض بيسمّي القيد", () => {
  it("قيد CHECK: اسم القيد في السجل", () => {
    const failure = refusal('new row for relation "landing_orders" violates check constraint "orders_total_positive"');
    expect(failure).toBeTruthy();
    expect(failure!.code).toBe("order_refused_by_constraint");
    expect(failure!.log).toContain("constraint=orders_total_positive");
    // والمستخدم بياخد جملة صادقة، مش «جرّب تاني».
    expect(failure!.message).not.toContain("جرّب تاني");
  });

  it("قيد NOT NULL برضه من العيلة، واسمه بيتبعت", () => {
    const failure = refusal('null value in column "total" violates not-null constraint "landing_orders_total_check"');
    expect(failure!.log).toContain("constraint=landing_orders_total_check");
  });

  it("والسجل فيه الكود والرسالة والتفاصيل والملاحظة كاملين", () => {
    const failure = refusal('violates check constraint "x"');
    for (const part of ["code=", "db=23514", "message=", "details=", "hint="]) {
      expect(failure!.log).toContain(part);
    }
  });
});
