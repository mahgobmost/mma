// الحارس: التطبيق مابيكتبش ولا بيحدّث `coupon_redemptions`.
//
// `0311`: `order_place` بتكتب صف الاستهلاك جوه نفس الـtransaction ومعاه `order_id` من أول لحظة. الكتابة
// القديمة من التطبيق كانت بتعمل صفوف بـ`order_id` فاضي (٥ صفوف على الحي) — كود اتحرق على أوردر مش موجود.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function files(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else if (/\.(ts|tsx)$/.test(path) && !/\.test\.tsx?$/.test(path)) out.push(path);
  }
  return out;
}

describe("who writes a coupon redemption", () => {
  it("no application file inserts, updates or deletes one", () => {
    const offenders: string[] = [];
    for (const file of [...files(join(root, "app")), ...files(join(root, "lib"))]) {
      const text = readFileSync(file, "utf8");
      if (!text.includes('"coupon_redemptions"')) continue;
      // القرايات مسموحة (عدّ الاستخدام لكل رقم). الكتابة لأ.
      const writes = /"coupon_redemptions"\)[\s\S]{0,120}?\.(insert|update|upsert|delete)\(/.exec(text);
      if (writes) offenders.push(`${file}: .${writes[1]}(`);
    }
    expect(offenders).toEqual([]);
  });

  it("the order function is the writer, and the migration says so", () => {
    const sql = readFileSync(join(root, "supabase/migrations/0311_coupon_redemption_is_written_with_the_order.sql"), "utf8");
    expect(sql).toContain("insert into public.coupon_redemptions");
    expect(sql).toContain("not exists");
  });
});
