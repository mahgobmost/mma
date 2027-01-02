#!/usr/bin/env node
// كلفة تريجر الويب هوكس على إدراج أوردر — على القاعدة الحقيقية.
//
//   SUPABASE_DB_URL=postgres://… node scripts/qa-webhook-trigger-cost.mjs [--samples 300]
//
// بيقيس نفس الإدراج مرتين جوّه معاملة واحدة: والتريجر شغال، وبعد ما يتقفل. الفرق هو كلفة التريجر.
// المعاملة بترجع في الآخر (`rollback`): مفيش أوردر ولا تسليم بيفضل في القاعدة.
//
// محتاج اتصال بصلاحية مالك الجدول (`alter table … disable trigger` مش متاح لأي دور).
import { Client } from "pg";

const arg = (name, fallback = null) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? fallback : process.argv[index + 1] ?? fallback;
};
const url = process.env.SUPABASE_DB_URL ?? process.env.DATABASE_URL ?? arg("--db");
if (!url) {
  console.error("محتاج SUPABASE_DB_URL (أو --db).");
  process.exit(2);
}
const samples = Number(arg("--samples", "300")) || 300;
// الشهادة بتتحقق دايمًا: `rejectUnauthorized: false` بتخلي أي وسيط يقرا كل استعلام في الاختبار.
const client = new Client({ connectionString: url, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: true } });

async function insertBatch(workspaceId, tag) {
  const started = process.hrtime.bigint();
  for (let i = 0; i < samples; i += 1) {
    await client.query(
      `insert into public.landing_orders (workspace_id, name, phone, governorate, address, order_no, total)
       values ($1, $2, $3, 'القاهرة', 'شارع الاختبار', $4, 500)`,
      [workspaceId, `قياس ${tag} ${i}`, `0109${String(Date.now() % 10000)}${String(i).padStart(4, "0")}`, 900000 + i],
    );
  }
  const elapsed = Number(process.hrtime.bigint() - started) / 1e6;
  return { samples, totalMs: Math.round(elapsed), perInsertMs: Number((elapsed / samples).toFixed(3)) };
}

async function main() {
  await client.connect();
  await client.query("begin");
  try {
    const trigger = await client.query(
      `select tgenabled from pg_trigger where tgname = 'landing_orders_webhook' and not tgisinternal`,
    );
    if (!trigger.rows.length) {
      console.error("التريجر مش موجود — الميجريشن 0384 لسه مااتطبقش. مش فشل، بس مش قياس.");
      await client.query("rollback");
      process.exit(2);
    }

    const workspace = (await client.query("select id from public.workspaces order by id limit 1")).rows[0]?.id;
    if (!workspace) {
      console.error("مفيش مساحة واحدة في القاعدة — الاختبار مش ممكن يتنفّذ.");
      await client.query("rollback");
      process.exit(2);
    }
    const orders = (await client.query("select count(*)::int as n from public.landing_orders")).rows[0].n;

    const withTrigger = await insertBatch(workspace, "بتريجر");
    await client.query("alter table public.landing_orders disable trigger landing_orders_webhook");
    const withoutTrigger = await insertBatch(workspace, "بلا تريجر");

    console.log(JSON.stringify({
      ordersInTable: orders,
      samples,
      withTrigger,
      withoutTrigger,
      deltaMsPerInsert: Number((withTrigger.perInsertMs - withoutTrigger.perInsertMs).toFixed(3)),
      note: "المعاملة اترجعت — مفيش صف بيفضل. الأرقام على القاعدة دي نفسها.",
    }, null, 1));
    await client.query("rollback");
    process.exit(0);
  } catch (error) {
    await client.query("rollback").catch(() => {});
    console.error(`فشل: ${error.message}`);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
}

void main();
