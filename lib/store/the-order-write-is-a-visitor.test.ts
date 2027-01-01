// أوردر الزائر بيتكتب من السيرفر، بس **بفرع الزائر**.
//
// `order_place` بتحقق من السعر (من `store_products`/`store_variants`) ومن الإجمالي، وبتصفّر الأعمدة
// الإدارية — في الفرع غير المخصوص بس. النداء بمفتاح الخدمة **من غير `p_visitor`** بيدخل الفرع المخصوص،
// فكل الحمايات دي بتتخطى: تجربة مسجلة قبلت `unit_price=1` و`total=1` على منتج بـ250.
//
// `0321` منعت `anon` من تنفيذ الدالة (كان أي حد يزوّر `p_ip` ويناديها)، فالمسار بقى service_role +
// `p_visitor => true` — والاتنين في `lib/orders/place-call.ts`. الاختبار ده بيفشل لو أي مسار رجع لنداء
// مباشر، أو نسي `p_visitor`.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const routes = ["app/api/store/cart-order/route.ts", "app/api/store/order/route.ts", "app/api/landing/order/route.ts"];
const call = readFileSync(join(root, "lib/orders/place-call.ts"), "utf8");

describe("كتابة أوردر الزائر", () => {
  for (const route of routes) {
    it(`${route}: بيمر على النداء الواحد`, () => {
      const source = readFileSync(join(root, route), "utf8");
      expect(source).toContain("callOrderPlace(");
      // النداء المباشر بالدالة ممنوع: أي واحد فيهم ممكن ينسى `p_visitor` أو الـIP.
      expect(source).not.toContain('.rpc("order_place"');
    });
  }

  it("النداء بيفتح فرع الزائر صريح", () => {
    expect(call).toContain("p_visitor: true");
    expect(call).toContain("p_ip");
  });
});
