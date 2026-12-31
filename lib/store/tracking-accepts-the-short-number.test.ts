// «1» was refused by the page that asks for «1».
//
// The tracking route looked orders up by `order_no`, but a guard above the lookup cut every number
// shorter than four characters — so the number printed on the customer's receipt was rejected before the
// query ran, with a message telling her to cut eight characters out of a link. The guard is gone; an empty
// box is the only thing the page refuses now.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/store/track/route.ts"), "utf8");

describe("التتبّع بياخد الرقم القصير", () => {
  it("مفيش شرط طول قبل البحث", () => {
    expect(route).not.toContain("number.length < 4");
    expect(route).not.toContain("number.length < 4)");
    expect(route).toMatch(/if \(!number\) return fail\(400, "bad_number"/);
  });

  it("مفيش نص بيطلب من العميل يقص حروف من اللينك", () => {
    expect(route).not.toContain("8 حروف");
    expect(route).toContain("رقم الأوردر اللي في رسالة التأكيد");
  });

  it("البحث بقى دالة واحدة بتطابق الرقم والموبايل والـslug", () => {
    // The read of the table answered `[]` under RLS: the page said «مفيش أوردر» about an order that exists.
    expect(route).toContain('sb.rpc("track_order"');
    expect(route).not.toContain('.from("landing_orders")');
  });

  it("الرقم القصير والآي دي بيعدّوا على نفس النداء — مفيش مسارين", () => {
    // Measured on the live page: the id answered «مش قادرين نقرا الأوردرات» and the short number answered
    // «مفيش أوردر», for the same shop. Two roads, two wrong answers. The function reads both shapes, so the
    // route calls it once and there is nothing left to branch on.
    expect(route.match(/sb\.rpc\("track_order"/g) ?? []).toHaveLength(1);
    expect(route).not.toContain("uuidPrefixRange");
    expect(route).not.toContain("matchOrder");
    // The number goes to the function as typed: `2` or `ebf66cb3-…`.
    expect(route).toContain("p_number: typed");
  });
});
