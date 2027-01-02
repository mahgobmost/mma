// A failure has a class, and the class decides what the customer is told.
//
// The live outage that made this file necessary: every refusal came back as «جرّب تاني», the log held
// nothing that named the cause, and the shop lost an hour of orders while the shopper kept pressing a
// button that could not work. A database fault is not something the customer can retry away.
import { describe, expect, it } from "vitest";
import { placeFailure, placedNumber } from "./place";

describe("what a failed placement says", () => {
  it("keeps the database's own code and does not ask the customer to retry a fault", () => {
    const failure = placeFailure({ data: null, error: { message: "permission denied for function order_place", code: "42501" } });
    // 42501 بقى ليه رسالة بتقول إن المتجر رفض البيانات — مش «جرّب تاني» على عطل في القاعدة.
    expect(failure?.code).toBe("order_refused_by_policy");
    expect(failure?.status).toBe(500);
    expect(failure?.message).not.toContain("جرّب تاني");
    expect(failure?.log).toContain("permission denied");
  });

  it("carries the function's own code when the function answered with one", () => {
    const failure = placeFailure({ data: { ok: false, code: "order_place_missing:payment_status" }, error: null });
    expect(failure?.code).toBe("order_place_missing:payment_status");
    expect(failure?.log).toContain("order_place_missing");
  });

  // 0307: الـtrigger مؤجّل، فالإجمالي الغلط بيترفض عند الـcommit وبيرجع `P0001` باسم الرسالة —
  // من غير المعالجة دي العميل بيشوف «السيستم مش قادر» ومحدش يعرف إن السبب حساب مش شبكة.
  it("says the total did not match the order's own parts", () => {
    const failure = placeFailure({
      data: null,
      error: { code: "P0001", message: "order_total_not_components: الإجمالي 700 مش مساوي السطور 650 + شحن 0 + رسوم 0 − خصم 0 = 650" },
    });
    expect(failure?.code).toBe("order_total_mismatch");
    expect(failure?.status).toBe(422);
    expect(failure?.message).toContain("الإجمالي مش مطابق");
    expect(failure?.message).not.toContain("جرّب تاني");
    expect(failure?.log).toContain("order_total_not_components");
  });

  it("says it is a limit when it is a limit", () => {
    const failure = placeFailure({ data: { ok: false, code: "too_many_orders", scope: "phone", count: 6 }, error: null });
    expect(failure?.status).toBe(429);
    expect(failure?.message).toContain("حد الأوردرات");
  });

  it("passes a placed order through", () => {
    expect(placeFailure({ data: { ok: true, id: "abc", order_no: 170 }, error: null })).toBeNull();
  });

  it("reads the number the customer sees", () => {
    expect(placedNumber({ ok: true, order_no: 170 }, "abc")).toBe(170);
    expect(placedNumber({ ok: true, number: 171 }, "abc")).toBe(171);
    expect(placedNumber({ ok: true }, "abc")).toBeNull();
  });
});
