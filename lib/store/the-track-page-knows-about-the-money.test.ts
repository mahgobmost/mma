// A refunded order told the customer «اتسلّم» and stopped there.
//
// The lookup answers with the parcel's state and nothing about the money, so a shopper whose cash had gone
// back read that her parcel arrived and had to guess the rest. The state is on the order already
// (`payment_status`); the route now says it, in the shop's own words, and the form can print it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { paymentStateOf } from "../orders/parity";

const route = readFileSync(join(process.cwd(), "app/api/store/track/route.ts"), "utf8");

describe("تتبّع الأوردر بيقول حالة الفلوس", () => {
  it("الرد فيه حالة الدفع بلفظ المتجر", () => {
    expect(route).toContain("payment: paymentStateOf(hit.payment_status)");
    expect(paymentStateOf("refunded").label).toBe("مردود للعميل");
    expect(paymentStateOf("refund_pending").label).toBe("في انتظار الاسترداد");
  });

  it("الأوردر المدفوع واللي مادفعش لسه بيتقالوا صح", () => {
    expect(paymentStateOf("paid").label).toBe("تم الدفع");
    expect(paymentStateOf(null).key).toBe("unpaid");
  });

  it("مفيش حالة دفع مخترعة لما العمود فاضي", () => {
    expect(route).not.toContain('payment: "refunded"');
  });
});
