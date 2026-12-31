// Three places where money nobody recorded was counted as zero.
//
// `?? 0` on a money column is a claim: it says the shop collected nothing, charged nothing, or sold at no
// price. The truth is that nobody wrote the number down, and a screen that prints 0 over it is a screen the
// merchant cannot audit.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { recordedFee } from "../orders/amount";
import { splitMoney } from "./revenue";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("null في فلوس مش صفر", () => {
  it("أوردر متوصّل من غير مبلغ محصّل ولا إجمالي بيتحسب «مش مقيس»، مش صفر إيراد", () => {
    const split = splitMoney([
      // The order that has no total and no collected amount: nothing about its money was ever written down.
      { status: "delivered", total: null, collected: null, shipping: 50, payment_status: "paid" },
      // A delivered order with a total falls back to that total — the documented behaviour, not a zero.
      { status: "delivered", total: 399, collected: null, shipping: 50, payment_status: "paid" },
      { status: "delivered", total: 100, collected: 100, shipping: 10, payment_status: "paid" },
    ]);
    expect(split.collected.amount).toBe(499);
    expect(split.collectedUnmeasured).toBe(1);
    expect(split.collected.count).toBe(3);
  });

  it("شحن مش متسجل = رسوم مش معروفة، مش صفر", () => {
    expect(recordedFee({ total: 500, wasQuantity: 1, wasUnitPrice: 450, shipping: null, discount: 0 })).toBeNull();
    expect(recordedFee({ total: 500, wasQuantity: 1, wasUnitPrice: 450, shipping: 50, discount: 0 })).toBe(0);
  });

  it("سطر سلة من غير سعر وحدة مايتكتبش صفر", () => {
    const route = read("app/api/store/cart-order/route.ts");
    expect(route).not.toContain("roundMoney(pricing.lines[0]?.unit ?? 0)");
    expect(route).toContain("typeof pricing.lines[0]?.unit === \"number\"");
  });

  it("والصندوق بيتحسب من الأرقام اللي اتسجلت فعلًا", () => {
    const source = read("lib/cod/revenue.ts");
    expect(source).not.toContain("bucket.amount += collectedAmountOf(order) ?? 0;");
    expect(source).toContain("if (collected === null) split.collectedUnmeasured += 1;");
  });
});
