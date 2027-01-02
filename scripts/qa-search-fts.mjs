#!/usr/bin/env node
// اختبار قبول للبحث العربي على قاعدة حقيقية — مش على نص الملف.
//
//   SUPABASE_DB_URL=postgres://… node scripts/qa-search-fts.mjs
//
// بيدخل بدور `authenticated` وبهوية مستخدم حقيقي، وبيزرع بياناته جوه معاملة واحدة وبيرجّعها في الآخر
// (`rollback`) — مفيش صف بيفضل في القاعدة. اللي بيقيسه:
//
//   ١) كلمة جوه وصف منتج بتلاقي المنتج (البحث القديم كان على الاسم بس: صفر).
//   ٢) الترتيب بـts_rank: اللي اسمه فيه الكلمة قبل اللي الكلمة عنده في الوصف، والترتيب مش أبجدي.
//   ٣) البحث من مساحة أ عن منتج/أوردر في مساحة ب: صفر — حتى لو بعت معرّف مساحة ب نفسه.
//   ٤) بادئة التليفون (بكود الدولة أو من غيره) وبادئة رقم الأوردر.
//   ٥) RLS مباشر على الجدول: صفر لمساحة مش من عضوياته.
//
// لو الميجريشن لسه مااتطبقش، السكربت بيقول كده ويخرج بـ2 (مش فشل، بس مش قياس كمان).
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

// كلمة اختبار عشوائية: مفيش منتج حقيقي هيلاقيها، ومفيش صف قديم هيلخبط النتيجة.
const TOKEN = `اختبار${Math.random().toString(36).slice(2, 8)}`;
const DESC_WORD = `وصف${Math.random().toString(36).slice(2, 6)}`;
const PHONE_DIGITS = `0100${String(Math.floor(Math.random() * 900000) + 100000)}`;
const ORDER_NO = String(Math.floor(Math.random() * 900000) + 100000);

const checks = [];
const record = (name, passed, got) => checks.push({ name, passed, got });

async function asUser(userId) {
  await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: userId, role: "authenticated" })]);
  await client.query("set local role authenticated");
}

async function main() {
  await client.connect();
  await client.query("begin");
  try {
    const hasFunctions = await client.query(
      `select to_regprocedure('public.store_search_products(uuid,text,integer)') is not null as products,
              to_regprocedure('public.store_search_orders(uuid,text,integer)') is not null as orders,
              to_regprocedure('public.store_search_customers(uuid,text,integer)') is not null as customers`,
    );
    if (!hasFunctions.rows[0]?.products || !hasFunctions.rows[0]?.orders || !hasFunctions.rows[0]?.customers) {
      console.error("دوال البحث مش موجودة في القاعدة — الميجريشن arabic_search_fts لسه مااتطبقش. مش فشل، بس مش قياس.");
      await client.query("rollback");
      process.exit(2);
    }

    // المستخدم: صاحب أكبر عدد عضويات (عشان نلاقي مساحة تانية يقدر يجرّب عليها «مش عضو فيها»).
    const user = arg("--user") ?? (await client.query(
      "select user_id from public.memberships where deleted_at is null group by user_id order by count(*) desc limit 1",
    )).rows[0]?.user_id;
    if (!user) {
      console.error("مفيش عضوية واحدة في القاعدة — الاختبار مش ممكن يتنفّذ.");
      await client.query("rollback");
      process.exit(2);
    }

    const mine = (await client.query(
      "select workspace_id from public.memberships where user_id = $1 and deleted_at is null order by workspace_id limit 1",
      [user],
    )).rows[0]?.workspace_id;
    const foreign = (await client.query(
      `select id from public.workspaces w
        where not exists (select 1 from public.memberships m where m.workspace_id = w.id and m.user_id = $1 and m.deleted_at is null)
        limit 1`,
      [user],
    )).rows[0]?.id ?? null;
    if (!mine) {
      console.error("المستخدم مش عضو في أي مساحة — الاختبار مش ممكن يتنفّذ.");
      await client.query("rollback");
      process.exit(2);
    }
    // مساحة «بره»: واحدة مش من عضوياته، أو واحدة جديدة لو القاعدة كلها من عضوياته.
    const other = foreign ?? (await client.query(
      "insert into public.workspaces (name) values ($1) returning id",
      [`مساحة اختبار البحث ${TOKEN}`],
    )).rows[0].id;

    // ── بيانات الاختبار (بصلاحيات الاتصال، قبل ما ننزل لدور authenticated)
    await client.query(
      `insert into public.store_products (workspace_id, name, description, price, currency, product_url)
       values ($1, $2, $3, 100, 'EGP', '/qa-search-1'),
              ($1, $4, $5, 200, 'EGP', '/qa-search-2'),
              ($6, $7, 'بره المساحة', 300, 'EGP', '/qa-search-3')`,
      [
        mine,
        `ساعة ${TOKEN}`,
        "منتج اختبار للبحث",
        `أباجورة ${DESC_WORD}`, // أبجديًا قبل «ساعة»، وكلمة الاختبار عنده في الوصف بس
        `فيه كلمة ${TOKEN} في الوصف بس`,
        other,
        `منتج ${TOKEN} بره`,
      ],
    );
    await client.query(
      `insert into public.landing_orders (workspace_id, name, phone, governorate, address, order_no)
       values ($1, $2, $3, 'القاهرة', 'شارع الاختبار', $4),
              ($5, $6, '01112223344', 'الجيزة', 'شارع تاني', 987654)`,
      [mine, `عميل ${TOKEN}`, `+20${PHONE_DIGITS.slice(1)}`, ORDER_NO, other, `عميل ${TOKEN} بره`],
    );

    await asUser(user);

    // ── قبل: شكل البحث القديم على نفس البيانات
    const before = await client.query(
      `select count(*)::int as n from public.store_products
        where workspace_id = $1 and deleted_at is null and name ilike '%' || $2 || '%'`,
      [mine, TOKEN],
    );
    const beforeOrder = await client.query(
      `select name from public.store_products
        where workspace_id = $1 and deleted_at is null order by name`,
      [mine],
    );
    const beforePhone = await client.query(
      `select count(*)::int as n from public.landing_orders where workspace_id = $1 and phone ilike '0100%'`,
      [mine],
    );

    // ── بعد
    const byWord = await client.query(
      `select p.name, r.rank from public.store_search_products($1, $2, 50) r
         join public.store_products p on p.id = r.id`,
      [mine, TOKEN],
    );
    const byDesc = await client.query(
      `select p.name from public.store_search_products($1, $2, 50) r
         join public.store_products p on p.id = r.id`,
      [mine, DESC_WORD],
    );
    const alphabetical = await client.query(
      `select name from public.store_products
        where workspace_id = $1 and deleted_at is null order by name`,
      [mine],
    );
    const phone = await client.query(`select order_no from public.store_search_orders($1, $2, 50)`, [mine, PHONE_DIGITS.slice(0, 6)]);
    const orderNo = await client.query(`select order_no from public.store_search_orders($1, $2, 50)`, [mine, ORDER_NO.slice(0, 3)]);
    const customers = await client.query(`select phone, name, orders from public.store_search_customers($1, $2, 50)`, [mine, TOKEN]);
    const foreignProduct = await client.query(`select count(*)::int as n from public.store_search_products($1, $2, 50)`, [other, TOKEN]);
    const foreignOrder = await client.query(`select count(*)::int as n from public.store_search_orders($1, $2, 50)`, [other, TOKEN]);
    const rawForeign = await client.query(`select count(*)::int as n from public.store_products where workspace_id = $1`, [other]);

    const names = byWord.rows.map((row) => row.name);
    const rankedOrder = names.join("|");
    const alphaOrder = alphabetical.rows.map((row) => row.name).join("|");

    // المنتج اللي الكلمة عنده في الوصف بس: اسمه مافيهوش الكلمة، وبرضه لازم يتلاقى.
    const byDescriptionOnly = names.filter((name) => !String(name).includes(TOKEN));
    record(
      "١. كلمة في وصف منتج بتلاقيه",
      byDescriptionOnly.length === 1 && names.length === 2,
      { found: names, descriptionOnly: byDescriptionOnly },
    );
    record(
      "٢. الترتيب بالأقرب مش أبجدي",
      names.length === 2 && String(names[0]).startsWith("ساعة") && rankedOrder !== alphaOrder,
      { ranked: names, alphabetical: alphabetical.rows.map((r) => r.name), ranks: byWord.rows.map((r) => Number(r.rank).toFixed(4)) },
    );
    record("٣. بادئة التليفون", phone.rows.some((row) => String(row.order_no) === ORDER_NO), phone.rows.map((r) => r.order_no));
    record("٤. بادئة رقم الأوردر", orderNo.rows.some((row) => String(row.order_no) === ORDER_NO), orderNo.rows.map((r) => r.order_no));
    record("٥. بحث العملاء", customers.rows.length === 1, customers.rows);
    record("٦. مساحة تانية: منتج", foreignProduct.rows[0].n === 0, foreignProduct.rows[0].n);
    record("٧. مساحة تانية: أوردر", foreignOrder.rows[0].n === 0, foreignOrder.rows[0].n);
    record("٨. RLS مباشر على الجدول", rawForeign.rows[0].n === 0, rawForeign.rows[0].n);

    const failed = checks.filter((check) => !check.passed);
    console.log(JSON.stringify({
      token: TOKEN,
      before: { "وصف في الاسم (ilike)": before.rows[0].n, "بادئة تليفون (ilike)": beforePhone.rows[0].n, "ترتيب أبجدي": beforeOrder.rows.map((r) => r.name) },
      checks,
      passed: checks.length - failed.length,
      total: checks.length,
    }, null, 1));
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
