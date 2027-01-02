import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// المرتجع لازم يوصل للأوردر.
//
// المقيس على الحي: مرتجع على أوردر #72 مشي `requested → approved → received` على `store_returns`،
// و`landing_orders` مااتغيّرش فيه ولا حقل — `status` فضل `delivered` و`returned_at` فضل `null`. يعني
// البضاعة رجعت للمخزن والطلب لسه محسوب مسلَّم، والتقارير بتعدّه إيراد.
//
// السبب: الكاتب الوحيد لـ`returned_at` كان إجراء «تم الإرجاع» في صفحة الأوردر، وموديول المرتجعات
// ماكانش بينده عليه. الحارس بيمنع رجوع الشكل ده: كاتب واحد (`order_mark_returned`)، وكل مسار بينادي عليه.
const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("المرتجع بيعلّم الأوردر", () => {
  it("موديول المرتجعات بينادي الكاتب الوحيد **بعد** ما الحالة اتغيّرت", () => {
    const route = read("app/api/returns/route.ts");
    expect(route).toContain('rpc("order_mark_returned"');
    expect(route).toMatch(/if \(next === "received" \|\| next === "refunded"\)/);
    // الترتيب هو العيب الأول: النداء قبل تغيير الحالة بيعدّ المرتجعات بحالتها القديمة.
    const statusAt = route.indexOf('rpc("store_return_set_status"');
    const markAt = route.indexOf('rpc("order_mark_returned"');
    expect(statusAt).toBeGreaterThan(-1);
    expect(markAt).toBeGreaterThan(statusAt);
    // وفشل النداء بيتسجل بصوت عالي، مش بيسكت.
    expect(route).toContain("order_mark_returned failed");
  });

  it("مفيش مسار بيكتب `returned_at` بنفسه — كاتب واحد بس", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(join(root, dir))) {
        const path = join(root, dir, name);
        if (statSync(path).isDirectory()) walk(`${dir}/${name}`);
        else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) files.push(`${dir}/${name}`);
      }
    };
    walk("app");
    walk("lib");
    const writers = files.filter((file) => /returned_at\s*:/.test(read(file)));
    expect(writers, `كتابة على returned_at بره الدالة: ${writers.join(" · ")}`).toEqual([]);
  });

  it("الدالة بتحافظ على القواعد: أول استلام، وكل الكميات، ومفيش لمس للفلوس", () => {
    const sql = read("supabase/migrations/0402_order_mark_returned.sql");
    // أول استلام بس: إعادة النداء مابتغيّرش التاريخ.
    expect(sql).toMatch(/returned_at = coalesce\(returned_at, now\(\)\)/);
    // القفل: مرتجعين متزامنين بيتسلسلوا على صف الأوردر.
    expect(sql).toMatch(/for update/);
    // الاكتمال لكل منتج/خيار، مش مجموع كميات.
    expect(sql).toMatch(/group by 1, 2/);
    expect(sql).toContain("v_missing = 0");
    // مرتجع بلا بنود مابيكتبش تاريخ رجوع.
    expect(sql).toMatch(/v_items > 0/);
    // والحالة مابتتقلبش لأوردر بلا بنود مباعة.
    expect(sql).toMatch(/v_lines > 0 and v_missing = 0/);
    // والفلوس مالهاش دعوة: `payment_status` مابتتلمسش هنا.
    expect(sql).not.toMatch(/payment_status\s*=/);
    // ومفيش رجوع لورا.
    expect(sql).toContain("status is distinct from 'returned'");
  });

  it("وليه rollback بنفس الرقم", () => {
    expect(read("supabase/migrations/0402_order_mark_returned.rollback.sql")).toContain("drop function if exists public.order_mark_returned(uuid)");
  });
});

// أي تحويل حالة على الأوردر بيكتب سطر في السجل.
//
// المقيس على الحي: أوردر #72 بقى `returned` و`returned_at` مضبوط، وسجل الأوردر لسه ٤ سطور كلهم بتاريخ
// ١ يناير. الحالة اتغيّرت والسجل مابيقولش إمتى ولا ليه. السطر بيتكتب من نفس النقطة اللي غيّرت.
describe("التحويل بيسيب أثر في السجل", () => {
  it("الدالة بتكتب سطر في order_tracking_events", () => {
    const sql = read("supabase/migrations/0404_order_mark_returned_writes_the_event.sql");
    expect(sql).toContain("insert into public.order_tracking_events");
    // ومن نفس النقطة اللي غيّرت — مش من الراوت.
    expect(sql).toMatch(/get diagnostics v_stamped = row_count/);
    expect(sql).toMatch(/get diagnostics v_flipped = row_count/);
  });

  it("ومابيكتبش سطر لما مفيش تغيير", () => {
    const sql = read("supabase/migrations/0404_order_mark_returned_writes_the_event.sql");
    expect(sql).toMatch(/if v_stamped \+ v_flipped > 0 then/);
  });
});
