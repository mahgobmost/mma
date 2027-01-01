// الحارس: متجر في وضع الصيانة ماياخدش أوردر من الكاشير، حتى لو الزائر عنده سلة جاهزة.
//
// العطل: البوابة كانت في الـ`layout` بس، والكاشير (`/api/store/order` و`/api/store/cart-order`) مابيسألش
// خالص — فمتجر مقفول عن قصد كان بياخد أوردرات وينقص مخزونه.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { closedStoreRefusal, cookieValue } from "./maintenance";

const on = { maintenance: { on: true, key: "k3y-abc" } };

describe("closedStoreRefusal", () => {
  it("refuses an order while the shop is closed", () => {
    const refusal = closedStoreRefusal(on, null);
    expect(refusal?.code).toBe("store_closed");
    expect(refusal?.message).toContain("مقفول");
  });

  it("lets the owner's own browser through with the key cookie", () => {
    expect(closedStoreRefusal(on, "k3y-abc")).toBeNull();
  });

  it("a wrong cookie opens nothing", () => {
    expect(closedStoreRefusal(on, "wrong")?.code).toBe("store_closed");
  });

  it("an open shop takes orders", () => {
    expect(closedStoreRefusal({ maintenance: { on: false } }, null)).toBeNull();
    expect(closedStoreRefusal({}, null)).toBeNull();
  });

  it("reads the key cookie out of the header the browser sends", () => {
    expect(cookieValue("a=1; st_key=k3y-abc; b=2", "st_key")).toBe("k3y-abc");
    expect(cookieValue("a=1", "st_key")).toBeNull();
    expect(cookieValue(null, "st_key")).toBeNull();
  });
});

describe("الكاشيرين", () => {
  for (const file of ["app/api/store/order/route.ts", "app/api/store/cart-order/route.ts"]) {
    it(`${file} asks the gate before it takes money`, () => {
      const route = readFileSync(join(process.cwd(), file), "utf8");
      expect(route).toContain("closedStoreRefusal(");
      expect(route).toMatch(/if \(closed\) return fail\(409, closed\.code, closed\.message\)/);
    });
  }
});
