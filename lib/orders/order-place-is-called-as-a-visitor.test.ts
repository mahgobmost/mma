// الحارس: التلات راوتات بتنادي `order_place` بـ`p_visitor => true` وبالـIP من الحافة.
//
// من غير `p_visitor` الدالة بتدخل فرع «التاجر المميّز» وبتتخطى إعادة حساب السعر — أي حد يبعت سعر 1
// على منتج بـ250 ويتقبل. الحارس ده بيلف على التلات ملفات، لأن واحد بينسى = السعر قابل للتزوير.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const routes = ["app/api/landing/order/route.ts", "app/api/store/order/route.ts", "app/api/store/cart-order/route.ts"];
const call = readFileSync(join(root, "lib/orders/place-call.ts"), "utf8");

describe("how the routes place an order", () => {
  it("every route goes through the one call", () => {
    for (const file of routes) {
      const source = readFileSync(join(root, file), "utf8");
      expect(source, file).toContain("callOrderPlace(");
      expect(source, file).not.toContain('.rpc("order_place"');
    }
  });

  it("the call says it is a visitor and carries the edge IP", () => {
    expect(call).toContain("p_visitor: true");
    expect(call).toContain("p_ip");
    expect(call).toContain("runWriter()");
  });

  it("still works on a database that has not been migrated yet", () => {
    expect(call).toContain("PGRST202");
    expect(call).toContain("42883");
    expect(call).toContain("the old one");
  });
});
