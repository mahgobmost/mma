#!/usr/bin/env node
// اختبار قبول للويب هوكس على قاعدة حقيقية — مش على نص الملف.
//
//   SUPABASE_DB_URL=postgres://… node scripts/qa-webhooks.mjs
//
// بيشتغل جوّه معاملة واحدة وبيرجّعها في الآخر (`rollback`): مفيش endpoint ولا تسليم بيفضل في القاعدة.
// اللي بيقيسه (نفس اللي اتقاس محليًا على Postgres، ومكتوب في docs/verify/webhooks.md):
//   ١) مفتاح التشفير غايِب → إنشاء الـendpoint بيفشل `webhook_key_missing`.
//   ٢) بالمفتاح: السر بيرجع مرة واحدة، والمخزّن مش نص صريح، والتاجر مايقراه ولا يفكّه.
//   ٣) أوردر جديد → صف تسليم واحد بـ`event_id` حتمي؛ ونفس الحدث تاني → لسه صف واحد.
//   ٤) ٥٠٠ → إعادة بعد ٦٠، وبعدها ٣٠٠، وبعدها `failed` بـ٣ محاولات.
//   ٥) نجاح بعد فشل بيصفّر عدّاد الفشل المتتالي؛ و٢٠ فشل بيعطّلوا الـendpoint بسبب مكتوب.
//   ٦) التريجر وقع → الأوردر بيتسجل عادي.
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

// الشهادة بتتحقق دايمًا: `rejectUnauthorized: false` بتخلي أي وسيط يقرا كل استعلام في الاختبار.
const client = new Client({ connectionString: url, ssl: url.includes("localhost") ? undefined : { rejectUnauthorized: true } });
const KEY = `qa-webhook-key-${Math.random().toString(36).slice(2, 12)}`;
const checks = [];
const record = (name, passed, got) => checks.push({ name, passed, got });

async function asRole(role, sub) {
  await client.query(`reset role`);
  await client.query(`set local role ${role}`);
  if (sub) await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub, role: "authenticated" })]);
}

async function main() {
  await client.connect();
  await client.query("begin");
  try {
    const exists = await client.query(`select to_regprocedure('public.webhook_create_endpoint(uuid,text,text[])') is not null as ok`);
    if (!exists.rows[0]?.ok) {
      console.error("دوال الويب هوكس مش موجودة — الميجريشن 0384 لسه مااتطبقش. مش فشل، بس مش قياس.");
      await client.query("rollback");
      process.exit(2);
    }

    // مستخدم ومساحة من القاعدة نفسها (زي حارس المستأجر)، ومساحة تانية للتأكد إن الإنشاء محصور بالعضوية.
    const user = arg("--user") ?? (await client.query(
      "select user_id from public.memberships where deleted_at is null group by user_id order by count(*) desc limit 1",
    )).rows[0]?.user_id;
    const mine = (await client.query(
      "select workspace_id from public.memberships where user_id = $1 and deleted_at is null and role in ('owner','editor') limit 1",
      [user],
    )).rows[0]?.workspace_id;
    if (!user || !mine) {
      console.error("مفيش مستخدم بدور تعديل — الاختبار مش ممكن يتنفّذ.");
      await client.query("rollback");
      process.exit(2);
    }

    await client.query("select set_config('app.webhook_key', $1, true)", [KEY]);

    // ١) بلا مفتاح: الإنشاء بيفشل
    await asRole("authenticated", user);
    await client.query("select set_config('app.webhook_key', '', true)");
    // أي خطأ متوقع جوّه معاملة بيلغيها — فبنتعلم نقطة رجوع قبل كل فحص متوقع يفشل.
    let missingKey = null;
    await client.query("savepoint expect_error");
    try {
      await client.query(`select * from public.webhook_create_endpoint($1, 'https://qa-webhooks.example.com/hook')`, [mine]);
    } catch (error) {
      missingKey = String(error.message);
      await client.query("rollback to savepoint expect_error");
    }
    record("١. غياب app.webhook_key بيمنع الإنشاء", /webhook_key_missing/.test(String(missingKey)), missingKey);

    // ٢) بالمفتاح
    await client.query("select set_config('app.webhook_key', $1, true)", [KEY]);
    const created = await client.query(
      `select * from public.webhook_create_endpoint($1, 'https://qa-webhooks.example.com/hook')`,
      [mine],
    );
    const endpointId = created.rows[0].id;
    const secret = created.rows[0].secret;
    record("٢أ. السر بيرجع من الإنشاء وشكله صح", /^whsec_[0-9a-f]{64}$/.test(String(secret)), String(secret).slice(0, 14) + "…");

    await asRole("service_role");
    const stored = await client.query(`select encode(secret_enc, 'escape') as enc from public.webhook_secrets where endpoint_id = $1`, [endpointId]);
    record("٢ب. المخزّن مشفّر مش نص صريح", Boolean(stored.rows[0]) && !String(stored.rows[0].enc).includes(secret), stored.rows.length);
    const decrypted = await client.query(`select public.webhook_secret($1) as s`, [endpointId]);
    record("٢ج. العامل بيفك السر زي ما اتولد", decrypted.rows[0]?.s === secret, decrypted.rows[0]?.s === secret);

    await asRole("authenticated", user);
    let merchantRead = "قرأ صف";
    await client.query("savepoint expect_error");
    try {
      const read = await client.query(`select count(*)::int as n from public.webhook_secrets`);
      merchantRead = read.rows[0].n === 0 ? "صفر صف" : "قرأ صف";
    } catch (error) {
      merchantRead = "permission denied";
      await client.query("rollback to savepoint expect_error");
    }
    record("٢د. التاجر مش شايف صف السر", merchantRead !== "قرأ صف", merchantRead);
    let merchantDecrypt = null;
    await client.query("savepoint expect_error");
    try {
      await client.query(`select public.webhook_secret($1)`, [endpointId]);
    } catch (error) {
      merchantDecrypt = String(error.message);
      await client.query("rollback to savepoint expect_error");
    }
    record("٢هـ. فك السر للتاجر مرفوض", Boolean(merchantDecrypt), merchantDecrypt);

    // ٣) أوردر جديد
    const order = await client.query(
      `insert into public.landing_orders (workspace_id, name, phone, governorate, address, order_no, total)
       values ($1, 'عميل اختبار', '01000000000', 'القاهرة', 'شارع', 9001, 500) returning id`,
      [mine],
    );
    await asRole("service_role");
    const deliveries = await client.query(`select event, event_id, status from public.webhook_deliveries where endpoint_id = $1`, [endpointId]);
    record("٣أ. الأوردر بيكتب تسليم واحد بـevent_id حتمي", deliveries.rows.length === 1 && deliveries.rows[0].event_id === `order:${order.rows[0].id}`, deliveries.rows);
    await client.query(
      `insert into public.webhook_deliveries (endpoint_id, workspace_id, event, event_id, payload)
       values ($1, $2, 'landing.order.created', $3, '{}'::jsonb)
       on conflict on constraint webhook_deliveries_once do nothing`,
      [endpointId, mine, `order:${order.rows[0].id}`],
    );
    const dup = await client.query(`select count(*)::int as n from public.webhook_deliveries where endpoint_id = $1`, [endpointId]);
    record("٣ب. نفس الحدث مرتين = صف واحد", dup.rows[0].n === 1, dup.rows[0].n);

    // ٤) المحاولات
    const claimed = await client.query(`select id from public.webhook_claim(10)`);
    const firstId = claimed.rows[0]?.id;
    const first = await client.query(`select * from public.webhook_record($1, false, 500, 'HTTP 500')`, [firstId]);
    const gap1 = (await client.query(`select extract(epoch from (next_attempt_at - now()))::int as g from public.webhook_deliveries where id = $1`, [firstId])).rows[0].g;
    const second = await client.query(`select * from public.webhook_record($1, false, 500, 'HTTP 500')`, [firstId]);
    const gap2 = (await client.query(`select extract(epoch from (next_attempt_at - now()))::int as g from public.webhook_deliveries where id = $1`, [firstId])).rows[0].g;
    const third = await client.query(`select * from public.webhook_record($1, false, 500, 'HTTP 500')`, [firstId]);
    record("٤أ. فشل ١ → إعادة بعد ٦٠ ثانية", first.rows[0].delivery_status === "pending" && gap1 >= 58 && gap1 <= 60, { status: first.rows[0].delivery_status, gap: gap1 });
    record("٤ب. فشل ٢ → إعادة بعد ٣٠٠ ثانية", second.rows[0].delivery_status === "pending" && gap2 >= 298 && gap2 <= 300, { status: second.rows[0].delivery_status, gap: gap2 });
    record("٤ج. فشل ٣ → failed", third.rows[0].delivery_status === "failed" && third.rows[0].attempts_made === 3, third.rows[0]);

    // ٥) عدّاد الفشل + التعطيل التلقائي
    const failures = (await client.query(`select consecutive_failures from public.webhook_endpoints where id = $1`, [endpointId])).rows[0].consecutive_failures;
    await client.query(`insert into public.landing_orders (workspace_id, name, phone, governorate, address, order_no) values ($1,'عميل ٢','01000000001','القاهرة','شارع',9002)`, [mine]);
    const nextClaim = (await client.query(`select id from public.webhook_claim(10)`)).rows[0].id;
    await client.query(`select * from public.webhook_record($1, true, 200, null)`, [nextClaim]);
    const reset = (await client.query(`select consecutive_failures from public.webhook_endpoints where id = $1`, [endpointId])).rows[0].consecutive_failures;
    record("٥أ. النجاح بيصفّر عدّاد الفشل", failures >= 3 && reset === 0, { afterThreeFailures: failures, afterSuccess: reset });

    await client.query(`update public.webhook_endpoints set consecutive_failures = 19 where id = $1`, [endpointId]);
    await client.query(`insert into public.landing_orders (workspace_id, name, phone, governorate, address, order_no) values ($1,'عميل ٣','01000000002','القاهرة','شارع',9003)`, [mine]);
    const thirdClaim = (await client.query(`select id from public.webhook_claim(10)`)).rows[0].id;
    await client.query(`select * from public.webhook_record($1, false, 500, 'HTTP 500')`, [thirdClaim]);
    const disabled = (await client.query(`select disabled_at, disabled_reason from public.webhook_endpoints where id = $1`, [endpointId])).rows[0];
    record("٥ب. تعطيل تلقائي عند ٢٠ والسبب مكتوب", Boolean(disabled.disabled_at) && String(disabled.disabled_reason).includes("20"), disabled);

    // ٦) التريجر وقع → الأوردر بيتسجل
    await client.query(`update public.webhook_endpoints set disabled_at = null, active = true where id = $1`, [endpointId]);
    await client.query(`reset role`);
    await client.query(`alter table public.webhook_deliveries rename to webhook_deliveries_qa_hidden`);
    await asRole("authenticated", user);
    const survived = await client.query(
      `insert into public.landing_orders (workspace_id, name, phone, governorate, address, order_no)
       values ($1, 'عميل ٤', '01000000003', 'القاهرة', 'شارع', 9004) returning id`,
      [mine],
    );
    await client.query(`reset role`);
    await client.query(`alter table public.webhook_deliveries_qa_hidden rename to webhook_deliveries`);
    const stillThere = await client.query(`select count(*)::int as n from public.landing_orders where id = $1`, [survived.rows[0].id]);
    record("٦. التريجر وقع والأوردر اتسجل", stillThere.rows[0].n === 1, survived.rows[0].id);

    const failed = checks.filter((check) => !check.passed);
    console.log(JSON.stringify({ checks, passed: checks.length - failed.length, total: checks.length }, null, 1));
    await client.query("rollback");
    process.exit(failed.length ? 1 : 0);
  } catch (error) {
    await client.query("rollback").catch(() => {});
    console.error(`فشل: ${error.message}`);
    process.exit(1);
  } finally {
    await client.end().catch(() => {});
  }
}

void main();
