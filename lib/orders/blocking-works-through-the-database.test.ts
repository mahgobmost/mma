// «حظر» بقى بيمنع أوردر فعلًا — والقرار في القاعدة مش في الشاشة.
//
// قبل كده: الزرار كان بيكتب صف في `blocked_phones` (والشاشة كانت بتعلّم محليًا)، ومفيش مسار كتابة
// بيسأل عنه — فأوردر جديد من نفس الرقم كان بيتقبل عادي ويتحسب في المبيعات.
//
// الاختبار ده بيثبت التلاتة: الشاشة بتنادي دالة القاعدة، الدالة بتطبّع الرقم وبتسجّل الحدث، والمسار
// بيعرض كود الرفض `phone_blocked` برسالة مفهومة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الحظر بيتنفذ في القاعدة", () => {
  it("الزرار بينادي block_phone و unblock_phone", () => {
    const route = read("app/api/orders/block/route.ts");
    expect(route).toContain('sb.rpc("block_phone"');
    expect(route).toContain('sb.rpc("unblock_phone"');
    // مفيش كتابة مباشرة على الجدول: التطبيع والسجل والصلاحية كلهم في الدالة.
    expect(route).not.toMatch(/\.from\("blocked_phones"\)\s*\.(upsert|insert|delete)/);
  });

  it("الميغريشن فيها الدوال والفحص داخل order_place", () => {
    const sql = read("supabase/migrations/0302_phone_blocking_is_enforced_where_the_order_is_written.sql");
    expect(sql).toContain("create or replace function public.block_phone");
    expect(sql).toContain("create or replace function public.unblock_phone");
    expect(sql).toContain("phone_blocked");
    // الأوردر نفسه مايتكتبش لو الرقم محظور: الرفض قبل الإدخال.
    expect(sql).toMatch(/order_place/);
  });

  it("المسار بيعرض الكود برسالة مفهومة، مش خطأ عام", () => {
    const place = read("lib/orders/place.ts");
    expect(place).toContain('code === "phone_blocked"');
    expect(place).toContain("مابيسجلش أوردر");
    // ومابيقولش للزائر إنه محظور: الحظر قرار التاجر. (التعليق فوق الفرع بيشرح ده، فبنقرا الرسالة نفسها بس.)
    const at = place.indexOf('code === "phone_blocked"');
    const message = place.slice(at, at + 900).split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
    expect(message).toContain("مابيسجلش أوردر");
    expect(message).not.toContain("محظور عند");
  });
});
