// أوردر الزائر بيتكتب بمفتاح عام، مش بمفتاح الخدمة.
//
// `order_place` بتحقق من السعر (من `store_products`/`store_variants`) ومن الإجمالي، وبتصفّر الأعمدة
// الإدارية — **في الفرع غير المخصوص بس**. النداء بمفتاح الخدمة بيدخل الفرع المخصوص، فكل الحمايات دي
// بتتخطى: تجربة مسجلة قبلت `unit_price=1` و`total=1` على منتج بـ250، وقبلت `status='delivered'` و
// `payment_order_no=777777`. المسار الحقيقي كان بيعمل كده بالظبط.
//
// الاختبار ده بيفشل لو أي مسار زائر رجّع النداء لمفتاح الخدمة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const routes = ["app/api/store/cart-order/route.ts", "app/api/store/order/route.ts", "app/api/landing/order/route.ts"];

describe("كتابة أوردر الزائر", () => {
  for (const route of routes) {
    it(`${route}: order_place بمفتاح عام`, () => {
      const source = readFileSync(join(process.cwd(), route), "utf8");
      // إما نداء مباشر، وإما عميل متسمّى `writer` — الاتنين مفتاح عام؛ الممنوع هو `sb` (الخدمة).
      expect(source).toMatch(/publicWriter\(\)\.rpc\("order_place"|const writer = publicWriter\(\);\s*\n[\s\S]{0,200}writer\.rpc\("order_place"/);
      expect(source).not.toContain('sb.rpc("order_place"');
      expect(source).toContain("publicWriter");
    });
  }
});
