// عملة واحدة في الجلسة الواحدة.
//
// السلة كانت بتكتب «2,890 EGP» (الكود الخام) والستور كله «2,890 ج.م» — نفس السعر بحرفين مختلفين
// على شاشتين على بعد ضغطة. الستور بقى بيتكتب من `egp()` في lib/store/money.ts، والسلة بقت بتنادي نفس
// الدالة بدل ما تركّب النص بنفسها.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { egp } from "./money";

const cart = readFileSync("components/store/cart-client.tsx", "utf8");

describe("عملة السلة", () => {
  it("بتمشي على نفس formatter الستور", () => {
    // عملة العرض بقت كود أو كود + سعر صرف (`Money`)؛ التحويل جوه `egp()`، والصياغة لسه واحدة.
    expect(cart).toMatch(/const money = \(value: number, currency: string \| Money = "EGP"\) => egp\(roundMoney\(value\), currency\)/);
    expect(cart).not.toMatch(/\}\s\$\{currency\}`/);
  });

  it("والمبلغ بيتكتب بالشكل اللي الزبون بيقره", () => {
    expect(egp(2890, "EGP")).toContain("ج.م");
    expect(egp(2890, "EGP")).not.toContain("EGP");
  });

  it("وغير الجنيه بيفضل بعملته", () => {
    expect(egp(100, "SAR")).toContain("ر.س");
  });
});
