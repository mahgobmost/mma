// `order_place` بيقرا `p_row->>'ip'` ويعدّ عليه حد الأوردرات لكل شبكة. الراوت كان معرّف `header()` ومش
// مستخدمها، والصف مابيبعتش `ip` — فالحد بيعدّ صفر للأبد ويقول «نضيف» وهو مش شايف حاجة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/store/cart-order/route.ts"), "utf8");
const fn = readFileSync(join(process.cwd(), "supabase/migrations/0272_order_place_records_fee.sql"), "utf8");
const landing = readFileSync(join(process.cwd(), "app/api/landing/order/route.ts"), "utf8");

describe("الأوردر بيحمل شبكته", () => {
  it("الدالة بتقرا ip من الصف", () => {
    expect(fn).toContain("p_row->>'ip'");
  });

  it("والراوت بتبعتها من هيدر الحافة", () => {
    // الـIP بقى بيتمرر صريح لـ`callOrderPlace` (باراميتر `p_ip`)، مش جوه الصف.
    const row = route.slice(route.indexOf("  const order = {"), route.indexOf("  const place = async"));
    expect(row).toContain('const ip = header("cf-connecting-ip") || null;');
    // والهيدر اللي بيجي من العميل مابيتاخدش.
    expect(row).not.toContain("x-forwarded-for");
  });

  it("ومسار اللاندنج كمان — البلد كان بيتسجل والـIP لأ", () => {
    expect(landing).toContain('const ip = header("cf-connecting-ip") || null;');
    expect(landing).toContain("...(ip ? { ip } : {})");
    expect(landing).not.toContain('header("x-forwarded-for")');
  });
});
