import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { CART_ORDER_KEYS, checkCartOrderBody } from "./cart-order-body";

const cart = readFileSync("components/store/cart-client.tsx", "utf8");
const route = readFileSync("app/api/store/cart-order/route.ts", "utf8");

describe("مفاتيح جسم طلب السلة", () => {
  it("كل مفتاح الشاشة بتبعته مقبول — الجرد من الكود نفسه", () => {
    // كل جسم بيتبعت من الشاشة، مفتاح مفتاح.
    const bodies = [...cart.matchAll(/body: JSON\.stringify\(\{([^}]*)\}/g)].map((m) => m[1] ?? "");
    expect(bodies.length).toBeGreaterThan(0);
    const sent = new Set<string>();
    for (const body of bodies) {
      for (const part of body.split(",")) {
        const key = part.split(":")[0]?.trim();
        if (key && /^[a-zA-Z_$][\w$]*$/.test(key)) sent.add(key);
      }
    }
    expect(sent.size).toBeGreaterThan(5);
    for (const key of sent) expect(CART_ORDER_KEYS as readonly string[], `الشاشة بتبعت «${key}»`).toContain(key);
  });

  it("`couponCode` مقبول كاسم بديل", () => {
    const shape = checkCartOrderBody({ slug: "s", couponCode: "SAVE10" });
    expect(shape.coupon).toBe("SAVE10");
    expect(shape.unknownKeys).toEqual([]);
  });

  it("`coupon` لسه شغال", () => {
    expect(checkCartOrderBody({ coupon: "SAVE10" }).coupon).toBe("SAVE10");
  });

  it("اسمين بقيمتين مختلفتين = تعارض، مش اختيار", () => {
    expect(checkCartOrderBody({ coupon: "SAVE10", couponCode: "SAVE20" }).couponConflict).toBe(true);
    expect(checkCartOrderBody({ coupon: "SAVE10", couponCode: "save10" }).couponConflict).toBe(false);
  });

  it("حقل مش معروف بيتقال", () => {
    expect(checkCartOrderBody({ slug: "s", discount: 35 }).unknownKeys).toEqual(["discount"]);
  });
});

describe("المسار بيرفض الحقل المش معروف وبيفهم الاسمين", () => {
  it("بيرفض بـ400", () => {
    expect(route).toContain("checkCartOrderBody(");
    expect(route).toContain("unknown_field");
    expect(route).toContain('"unknown_field",');
  });
  it("بيقرا الكود من الاسمين", () => {
    expect(route).not.toContain('String(body.coupon ?? "")');
    expect(route).toContain("shape.coupon");
  });
});

describe("مسار الأوردر المفرد كمان", () => {
  const single = readFileSync("app/api/store/order/route.ts", "utf8");
  it("بيقرا الكود من الاسمين", () => {
    expect(single).toContain("checkCartOrderBody(");
    expect(single).not.toContain('String(body.coupon ?? "")');
  });
});
