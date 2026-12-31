// The dashboard stopped saying «اتحصّل 399» about money that went back. The order page kept saying
// «تم الدفع» above a block that read «مردود للعميل −399 · الصافي 0» — the badge contradicted the row under it.
import { describe, expect, it } from "vitest";
import { paymentStateFor, paymentStateWithRefunds } from "./parity";

const paid = paymentStateFor("paid", "delivered", "cod");

describe("the payment line on an order", () => {
  it("says the money came back when it all came back", () => {
    const shown = paymentStateWithRefunds(paid, { refunds: 1, refunded: 399, net: 0 });
    expect(shown.label).toBe("مردود للعميل");
    expect(shown.label).not.toBe(paid.label);
  });

  it("a partial refund says so, and stops claiming the whole payment", () => {
    // The list already said «مردود جزئيًا» here while this function kept «تم الدفع»: one order, two answers.
    expect(paymentStateWithRefunds(paid, { refunds: 1, refunded: 100, net: 299 }).label).toBe("مردود جزئيًا");
  });

  it("says nothing new when nothing was refunded", () => {
    expect(paymentStateWithRefunds(paid, { refunds: 0, refunded: 0, net: 399 }).label).toBe(paid.label);
  });

  it("does not claim a refund when the collected amount is unknown", () => {
    // «مش مسجّل» is not zero: an order with no recorded collection cannot be fully refunded by arithmetic.
    expect(paymentStateWithRefunds(paid, { refunds: 1, refunded: 399, net: null }).label).toBe(paid.label);
  });
});
