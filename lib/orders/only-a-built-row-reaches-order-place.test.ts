// الحارس: مفيش راوت بيمرّر جسم الطلب للقاعدة زي ما هو.
//
// `order_place` بتاخد الصف كـ`jsonb` كامل، و`0287` بيصفّي ٤ مفاتيح بس. الحماية الحقيقية إن الراوت
// بيبني الصف بإيده من حقول يعرفها. أي راوت جديد يمرّر `body` على طول = الزائر يكتب `status:"delivered"`
// و`payment_status:"paid"` و`cod_collected`.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const ROUTES = ["app/api/store/order/route.ts", "app/api/store/cart-order/route.ts", "app/api/landing/order/route.ts"];

describe("الصف اللي بيوصل لـorder_place", () => {
  for (const file of ROUTES) {
    it(`${file}: بيبني الصف من حقول، مش من الجسم`, () => {
      const src = readFileSync(file, "utf8");
      // النداء عبر الغلاف الموحّد.
      expect(src).toContain("callOrderPlace(");
      // ممنوع تمرير الجسم كصف.
      expect(src).not.toMatch(/p_row:\s*body\b/);
      expect(src).not.toMatch(/row:\s*body\b/);
      // وممنوع نشر الجسم جوه الصف (spread).
      expect(src).not.toMatch(/row:\s*\{[^}]*\.\.\.body/);
    });
  }

  it("الغلاف بيمرّر p_visitor وp_ip من الحافة", () => {
    const call = readFileSync("lib/orders/place-call.ts", "utf8");
    expect(call).toContain("p_visitor: true");
    expect(call).toContain("p_ip");
  });
});
