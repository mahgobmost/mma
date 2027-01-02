// الحارس: السلة اللي بقى لها أوردر بتتعلم — مش عمود بيتقري ومحدش بيكتبه.
//
// العيب المقيس: أوردر #92 اتعمل من سلة (349 + 50 شحن + 15 = 414)، وصف السلة في القاعدة فضل
// `recovered_order_id: null` — فلتر «رجعت أوردر» في `/carts` رجع صفر للأبد، مع إن العمود موجود من
// `0100` وفيه تريجر بيقراه. الكاتب كان ناقص، مش العمود.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("سلة اتحوّلت لأوردر", () => {
  it("المسار بيربط السلة بالأوردر بعد ما يتسجل", () => {
    const route = read("app/api/store/cart-order/route.ts");
    expect(route).toContain('sb.rpc("cart_mark_recovered"');
    // بعد التأكد إن الأوردر اتسجل — مش قبله.
    const placed = route.indexOf("order_write_failed");
    const linked = route.indexOf("cart_mark_recovered");
    expect(placed).toBeGreaterThan(0);
    expect(linked).toBeGreaterThan(placed);
    // والفشل في الربط مايوقفش الأوردر (الأوردر اتسجل خلاص).
    expect(route).toMatch(/linked\.error\)[\s\S]{0,80}console\.error/);
  });

  it("المتصفح بيبعت توكن السلة مع الأوردر", () => {
    const client = read("components/store/cart-client.tsx");
    expect(client).toContain("cartToken: cartToken(slug)");
    expect(read("lib/store/cart-order-body.ts")).toContain('"cartToken"');
  });

  it("الدالة في القاعدة مفتاحها التوكن، وبتتندى من غير قراية صفوف", () => {
    const sql = read("supabase/migrations/0410_cart_mark_recovered.sql");
    expect(sql).toContain("security definer");
    expect(sql).toMatch(/where c\.token = btrim\(p_token\)/);
    expect(sql).toContain("and c.recovered_order_id is null");
    // الأوردر لازم يكون تابع لنفس المساحة.
    expect(sql).toMatch(/landing_orders o where o\.id = p_order and o\.workspace_id = p_workspace/);
    // ومفيش `select` بيرجّع صفوف للزائر.
    expect(sql).not.toMatch(/returns table/i);
    expect(read("supabase/migrations/0410_cart_mark_recovered.rollback.sql")).toContain("drop function public.cart_mark_recovered");
  });

  it("الفلتر اللي بيقرا العمود لسه موجود — عشان الكاتب يبان", () => {
    expect(read("app/carts/page.tsx")).toContain('request.not("recovered_order_id", "is", null)');
  });
});
