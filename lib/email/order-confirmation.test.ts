import { describe, expect, it } from "vitest";
import { orderConfirmationEmail } from "./order-confirmation";

describe("orderConfirmationEmail", () => {
  it("writes the order number, the lines and the total", () => {
    const mail = orderConfirmationEmail({
      orderNo: 1042,
      name: "منى",
      bundle: "سيرم فيتامين سي × 2",
      total: 1300,
      shipping: 75,
      governorate: "القاهرة",
      storeName: "XT Stores",
    });
    expect(mail.subject).toBe("تأكيد طلبك رقم 1042 — XT Stores");
    expect(mail.text).toContain("أهلًا منى،");
    expect(mail.text).toContain("سيرم فيتامين سي × 2");
    expect(mail.text).toContain("الشحن: 75\u00A0ج.م");
    expect(mail.text).toContain("الإجمالي: 1,300\u00A0ج.م");
    expect(mail.text).toContain("التوصيل: القاهرة");
  });

  it("says the total is confirmed later instead of printing a zero", () => {
    const mail = orderConfirmationEmail({
      orderNo: null,
      name: null,
      bundle: null,
      total: null,
      shipping: null,
      governorate: null,
      storeName: "XT Stores",
    });
    expect(mail.text).not.toContain("0\u00A0ج.م");
    expect(mail.text).toContain("الإجمالي بيتأكد معاك قبل الشحن.");
    expect(mail.subject).toBe("تأكيد طلبك من XT Stores");
  });

  it("writes the money in the shop's own currency, not the pound", () => {
    const mail = orderConfirmationEmail({
      orderNo: 77,
      name: "سارة",
      bundle: "عطر × 1",
      total: 240,
      shipping: 30,
      currency: "SAR",
      governorate: "الرياض",
      storeName: "متجر الرياض",
    });
    expect(mail.text).toContain("الإجمالي: 240\u00A0ر.س");
    expect(mail.text).not.toContain("ج.م");
  });

  it("prints the discount with the code that took it off, and nothing when there is none", () => {
    const withCode = orderConfirmationEmail({
      orderNo: 78,
      name: "منى",
      bundle: "سيرم × 1",
      total: 450,
      shipping: 50,
      discount: 50,
      couponCode: "SAVE10",
      governorate: "الجيزة",
      storeName: "XT Stores",
    });
    expect(withCode.text).toContain("الخصم (SAVE10): -50\u00A0ج.م");
    const withoutCode = orderConfirmationEmail({
      orderNo: 79,
      name: "منى",
      bundle: "سيرم × 1",
      total: 450,
      shipping: 50,
      discount: 0,
      couponCode: null,
      governorate: "الجيزة",
      storeName: "XT Stores",
    });
    expect(withoutCode.text).not.toContain("الخصم");
  });
});
