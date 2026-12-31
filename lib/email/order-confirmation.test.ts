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
    expect(mail.text).toContain("الشحن: 75 EGP");
    expect(mail.text).toContain("الإجمالي: 1,300 EGP");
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
    expect(mail.text).not.toContain("0 EGP");
    expect(mail.text).toContain("الإجمالي بيتأكد معاك قبل الشحن.");
    expect(mail.subject).toBe("تأكيد طلبك من XT Stores");
  });
});
