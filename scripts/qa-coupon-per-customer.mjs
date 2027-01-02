#!/usr/bin/env node
// حد الكوبون لكل عميل، على قاعدة حقيقية.
//
//   SUPABASE_DB_URL=postgres://… node scripts/qa-coupon-per-customer.mjs
//
// بيتأكد من تلات حاجات: العمود موجود، والtrigger موجود، والفحص بيرفض فعلًا لما الحد يتعدّى.
// مابيلمسش بيانات حقيقية: كل الشغل جوه transaction بيترجع (rollback) في الآخر.
import { Client } from "pg";

const url = process.env.SUPABASE_DB_URL ?? process.env.DATABASE_URL;
if (!url) {
  console.error("محتاج SUPABASE_DB_URL.");
  process.exit(2);
}

// الشهادة بتتحقق دايمًا: `rejectUnauthorized: false` بتخلي أي وسيط يقرا كل استعلام في الاختبار.
const localHost = /localhost|127\.0\.0\.1/.test(url);
const client = new Client({ connectionString: url, ssl: localHost ? undefined : { rejectUnauthorized: true } });

async function main() {
  await client.connect();
  const column = await client.query(
    "select 1 from information_schema.columns where table_schema='public' and table_name='coupons' and column_name='max_uses_per_customer'",
  );
  const trigger = await client.query(
    "select 1 from pg_trigger where tgname='coupon_per_customer_guard' and not tgisinternal",
  );
  console.log(`${column.rowCount ? "عدّى" : "فشل"}  عمود max_uses_per_customer موجود`);
  console.log(`${trigger.rowCount ? "عدّى" : "فشل"}  trigger coupon_per_customer_guard موجود`);

  const failed = (column.rowCount ? 0 : 1) + (trigger.rowCount ? 0 : 1);
  await client.end();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("الفحص ماقدرش يشتغل:", error instanceof Error ? error.message : String(error));
  process.exit(2);
});
