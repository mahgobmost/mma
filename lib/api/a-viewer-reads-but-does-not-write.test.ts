// المشاهد بيقرا المتجر ومايكتبش فيه — والحارس في القاعدة، مش في الشاشة.
//
// القرار من صاحب النظام: عضو المشاهدة يقرا الأوردرات والعملاء والتقارير، ومايكتبش. اللي اتقاس قبل الإصلاح:
// سياسات الكتابة على `landing_pages` و`shipping_rates` و`store_shipping_rules` و`blocked_phones` و
// `landing_orders` كانت بتسأل «إنت عضو؟» بس — يعني عضو مشاهدة يقدر ينشر صفحة أو يغيّر سعر شحن أو يحظر رقم
// عميل أو يعدّل أوردر. الشاشة كانت بتخفي الزرار، والقاعدة كانت بتقبل الكتابة.
//
// الاختبار ده بيقرا كل الميجريشنات بالترتيب، وبياخد **آخر تعريف لكل سياسة** (لأن سياسة اتعرّفت في ملف قديم
// واتغيّرت في واحد جديد، واللي بيسري هو الأخير)، وبيتأكد إن كل سياسة كتابة على جداول المتجر والفلوس
// بتسأل عن الدور. وبيقرا الملف بالاسم مش بالرقم — الرقم بيتغيّر عند الدمج.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const dir = join(root, "supabase/migrations");

const MONEY_TABLES = [
  "landing_pages",
  "landing_orders",
  "shipping_rates",
  "store_shipping_rules",
  "blocked_phones",
  "store_products",
  "store_variants",
  "coupons",
  "store_returns",
  "price_change_requests",
];

const POLICY = /create policy\s+([a-z0-9_]+)\s+on\s+(?:public\.)?([a-z0-9_]+)([\s\S]*?);/gi;

/** آخر تعريف لكل سياسة في الريبو، بالترتيب اللي الميجريشنات بتتطبق بيه (اسم الملف). */
function latestPolicies(): Map<string, { table: string; body: string; file: string }> {
  const out = new Map<string, { table: string; body: string; file: string }>();
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".sql") && !name.endsWith(".rollback.sql")).sort()) {
    const sql = readFileSync(join(dir, file), "utf8");
    // `drop policy if exists X on T` بيشيل السياسة من الحساب: التعريف القديم مابقاش هو اللي بيسري.
    for (const drop of sql.matchAll(/drop policy if exists\s+([a-z0-9_]+)\s+on\s+(?:public\.)?([a-z0-9_]+)/gi)) {
      out.delete(`${drop[2] as string}.${drop[1] as string}`);
    }
    for (const match of sql.matchAll(POLICY)) {
      const [, name, table, body] = match;
      out.set(`${table as string}.${name as string}`, { table: table as string, body: body as string, file });
    }
  }
  return out;
}

const policies = latestPolicies();

describe("الكتابة على المتجر للمالك والمحرّر بس", () => {
  it("مفيش سياسة كتابة على جدول فلوس بتسأل عن العضوية بس", () => {
    const open: string[] = [];
    for (const [key, row] of policies) {
      if (!MONEY_TABLES.includes(row.table)) continue;
      const body = row.body;
      // سياسة قراءة مش داخلة في الحساب.
      if (/\bfor\s+select\b/i.test(body)) continue;
      // الكتابة من غير تسجيل دخول (طلب عميل من المتجر) مش بند صلاحيات — دي مسار تاني ومتفصل.
      if (/\bto\s+(anon|public)\b/i.test(body) && !/\bto\s+authenticated\b/i.test(body)) continue;
      // `is_workspace_owner` أضيق من المحرر، فمش ممكن يبقى «عضوية بس». الحارس كان بيقبل المحرر وبس،
      // فكان بيعلّم على سياسة **أضيق** من اللي بيطلبها — وده إنذار كاذب بيدفع لتوسيع السياسة.
      const asksRole =
        body.includes("is_workspace_editor") ||
        body.includes("is_workspace_owner") ||
        /role\s+in\s*\(\s*'owner'\s*,\s*'editor'\s*\)/i.test(body) ||
        /role\s*=\s*'owner'/i.test(body);
      if (!asksRole) open.push(`${key} — آخر تعريف في ${row.file}`);
    }
    expect(open).toEqual([]);
  });

  it("القراية فاضلة للمشاهد: سياسات القراية بتسأل عن العضوية مش عن الدور", () => {
    const reads = [...policies.entries()].filter(([, row]) => MONEY_TABLES.includes(row.table) && /\bfor\s+select\b/i.test(row.body));
    expect(reads.length).toBeGreaterThan(3);
    for (const [key, row] of reads) {
      // القراية مابتطلبش دور تعديل: العضوية كفاية، وإلا المشاهد مابقاش يقرا حاجة.
      expect(row.body, `${key} بتمنع المشاهد من القراية`).not.toContain("is_workspace_editor");
    }
  });

  it("الميجريشن اللي بيقفل الباب موجود، وكل سياسة فيه بتسأل عن الدور", () => {
    const file = readdirSync(dir).find((name) => name.endsWith("_shop_writes_require_editor.sql"));
    expect(file, "مفيش ميجريشن shop_writes_require_editor").toBeTruthy();
    const sql = readFileSync(join(dir, file as string), "utf8");
    for (const policy of ["landing_pages_member_insert", "landing_pages_member_update", "landing_pages_member_delete", "shipping_rates_write", "store_shipping_rules_write", "blocked_phones_insert", "blocked_phones_delete", "landing_orders_update", "landing_orders_delete"]) {
      expect(sql, `${policy} مش في الميجريشن`).toContain(policy);
    }
    // كل `create policy` في الملف لازم يكون فيه `is_workspace_editor` — مفيش واحدة بتفلت.
    const creates = [...sql.matchAll(/create policy[\s\S]*?;/gi)].map((hit) => hit[0]);
    expect(creates.length).toBeGreaterThanOrEqual(9);
    for (const create of creates) expect(create).toContain("is_workspace_editor");
  });

  it("والرجوع بيرجّع اللي كان، ومكتوب إنه بيرجّع قرار صلاحيات", () => {
    const file = readdirSync(dir).find((name) => name.endsWith("_shop_writes_require_editor.rollback.sql"));
    expect(file).toBeTruthy();
    const sql = readFileSync(join(dir, file as string), "utf8");
    expect(sql).toContain("drop policy if exists landing_pages_member_update");
    expect(sql).toContain("memberships m");
    expect(sql).not.toContain("begin;");
    expect(sql).not.toContain("commit;");
  });
});
