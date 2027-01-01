// الحارس: أوردر رجع مايفضلش «مدفوع»، والتقارير ماتحسبهوش إيراد.
import { describe, expect, it } from "vitest";
import { needsRefundQuestion, paymentAfterReturn } from "./return-money";

describe("the money of a returned order", () => {
  it("a paid order that comes back waits for its refund, it is not still paid", () => {
    expect(paymentAfterReturn("returned", "paid")).toBe("refund_pending");
    expect(paymentAfterReturn("shipment_returned", "paid")).toBe("refund_pending");
    expect(paymentAfterReturn("returning", "paid")).toBe("refund_pending");
  });

  it("a refund already recorded stays recorded", () => {
    expect(paymentAfterReturn("returned", "refunded")).toBeNull();
    expect(paymentAfterReturn("returned", "refund_pending")).toBeNull();
  });

  it("an order that never collected anything is left alone", () => {
    expect(paymentAfterReturn("returned", "unpaid")).toBeNull();
    expect(paymentAfterReturn("returned", null)).toBeNull();
  });

  it("nothing happens on a status that is not a return", () => {
    expect(paymentAfterReturn("delivered", "paid")).toBeNull();
    expect(paymentAfterReturn("shipped", "paid")).toBeNull();
  });

  it("the screen is asked about the refund when money came in", () => {
    expect(needsRefundQuestion("returned", "paid")).toBe(true);
    expect(needsRefundQuestion("returned", "unpaid")).toBe(false);
  });
});

// الوايرينج: المسار لازم يستعمل الدالة دي، مش نسخة تانية من القاعدة.
import { readFileSync } from "node:fs";
describe("the status route asks the rule, it does not re-implement it", () => {
  it("the return rule is imported and applied on the patch", () => {
    const route = readFileSync("app/api/orders/status/route.ts", "utf8");
    expect(route).toContain('from "@/lib/orders/return-money"');
    expect(route).toContain("paymentAfterReturn(");
  });
  it("the order screen asks the refund question after a return", () => {
    const page = readFileSync("app/orders/[id]/page.tsx", "utf8");
    expect(page).toContain("setRefundAsk(");
    expect(page).toContain("رجّعت الفلوس للعميل؟");
  });
});
