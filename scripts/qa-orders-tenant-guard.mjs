#!/usr/bin/env node
// حارس المستأجر على قاعدة حقيقية — مش على نص الملف.
//
//   SUPABASE_DB_URL=postgres://… node scripts/qa-orders-tenant-guard.mjs [--user <uuid>]
//
// بيدخل بدور `authenticated` وبهوية مستخدم حقيقي، وينادي `orders_page()` بالشكلين اللي بيسرّبوا:
// من غير `p_workspace_id`، وبـ`p_workspace_id` لمساحة المستخدم مش عضو فيها. أي صف من مساحة تانية = فشل.
// الاختبار اللي في `lib/db/orders-page-tenant-guard.test.ts` بيحرس النص؛ ده بيحرس السلوك.
import { Client } from "pg";

const arg = (name) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1] ?? null;
};

const url = process.env.SUPABASE_DB_URL ?? process.env.DATABASE_URL ?? arg("--db");
if (!url) {
  console.error("محتاج SUPABASE_DB_URL (أو --db).");
  process.exit(2);
}

// الشهادة بتتحقق دايمًا. `rejectUnauthorized: false` كانت بتخلي أي وسيط يقرا كل استعلام في الاختبار،
// ومفيش حالة محتاجة الاستثناء ده: قاعدة QA شهادتها سليمة، والسيرفر المحلي مش عليه TLS أصلاً.
const localHost = /localhost|127\.0\.0\.1/.test(url);
const client = new Client({ connectionString: url, ssl: localHost ? undefined : { rejectUnauthorized: true } });

const LEAK = (fn, extra = "") => `
  select count(*)::int as leaked
  from json_array_elements((public.${fn}(p_limit => 200 ${extra})::json) -> 'rows') r
  where (r ->> 'workspace_id')::uuid not in (
    select workspace_id from public.memberships where user_id = auth.uid() and deleted_at is null
  )`;

async function main() {
  await client.connect();

  const user = arg("--user") ?? (await client.query(
    "select user_id from public.memberships where deleted_at is null group by user_id order by count(*) desc limit 1",
  )).rows[0]?.user_id;

  if (!user) {
    console.error("مفيش عضوية واحدة في القاعدة — الاختبار مش ممكن يتنفّذ. مش فشل، بس مش قياس كمان.");
    process.exit(2);
  }

  const foreign = (await client.query(
    `select id from public.workspaces w
      where not exists (select 1 from public.memberships m
                         where m.workspace_id = w.id and m.user_id = $1 and m.deleted_at is null)
      limit 1`,
    [user],
  )).rows[0]?.id ?? null;

  const results = [];
  await client.query("begin");
  try {
    await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: user, role: "authenticated" })]);
    await client.query("set local role authenticated");

    for (const fn of ["orders_page", "orders_page_risk"]) {
      const bare = await client.query(LEAK(fn));
      results.push({ check: `${fn} بدون workspace`, leaked: bare.rows[0].leaked });
      if (foreign) {
        const scoped = await client.query(LEAK(fn, `, p_workspace_id => '${foreign}'`));
        results.push({ check: `${fn} على مساحة غريبة ${foreign}`, leaked: scoped.rows[0].leaked });
      }
    }
  } finally {
    await client.query("rollback");
    await client.end();
  }

  let failed = 0;
  for (const row of results) {
    const ok = row.leaked === 0;
    if (!ok) failed += 1;
    console.log(`${ok ? "عدّى" : "فشل"}  ${row.check} — صفوف مسرّبة: ${row.leaked}`);
  }
  console.log(`المستخدم: ${user} · الفحوص: ${results.length} · الفشل: ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("الحارس ماقدرش يشتغل:", error instanceof Error ? error.message : String(error));
  process.exit(2);
});
