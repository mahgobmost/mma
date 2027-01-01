// الحارس: الشحن المجاني بيتقال للعميل بحدّه، مش يتفاجئ إن الرقم بقى صفر.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/store/cart-order/route.ts"), "utf8");
const cart = readFileSync(join(root, "components/store/cart-client.tsx"), "utf8");

describe("free shipping", () => {
  it("comes back with the threshold and what is still missing", () => {
    expect(route).toContain("freeShipping: {");
    expect(route).toContain("freeOver: rules.freeOver ?? null");
    expect(route).toContain("remaining:");
  });

  it("is said on the order review, in the shopper's words", () => {
    expect(cart).toContain("data-q-free");
    expect(cart).toContain("الشحن مجاني فوق");
    expect(cart).toContain("ناقص");
  });
});
