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

  it("البحث نفسه لسه بـorder_no، والبادئة احتياطي", () => {
    expect(route).toContain('.eq("order_no", number)');
    expect(route).toContain("uuidPrefixRange");
  });
});
