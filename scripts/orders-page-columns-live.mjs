// هل قايمة الأعمدة في الريبو هي نفسها القايمة على الحي؟
//
// `orders_page` بقت بتسمّي أعمدتها بالاسم بدل `o.*` (ميجريشن 0196). الاسم بيمنع الـ403 اللي النجمة
// سبّبته، بس بيفتح باب تاني: عمود جديد يتضاف للجدول ومحدش يضيفه للدالة، فيختفي من الرد بصمت.
// السكربت ده بياخد الأسماء من الملف ويسأل القاعدة عن كل واحد فيها. مش جزء من `npm run check`
// (الـCI مابيشوفش الشبكة) — بيتشغّل بعد أي ميجريشن بيلمس `landing_orders`.
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const migration = readFileSync(join(root, "supabase/migrations/0196_orders_page_named_columns.sql"), "utf8");
const config = readFileSync(join(root, "lib/config.ts"), "utf8");

const url = /NEXT_PUBLIC_SUPABASE_URL\s*\?\?\s*"([^"]+)"/.exec(config)?.[1] ?? "";
const key = /NEXT_PUBLIC_SUPABASE_ANON_KEY\s*\?\?\s*"([^"]+)"/.exec(config)?.[1] ?? "";
if (!url || !key) {
  console.error("مش لاقي رابط القاعدة أو المفتاح في lib/config.ts");
  process.exit(1);
}

const columns = [...new Set([...migration.matchAll(/\bo\.([a-z_]+)/g)].map((hit) => hit[1]))].sort();
if (columns.length === 0) {
  console.error("مفيش أعمدة في الملف — القايمة اتقريت غلط.");
  process.exit(1);
}

const missing = [];
for (const column of columns) {
  const reply = await fetch(`${url}/rest/v1/landing_orders?select=${column}&limit=0`, { headers: { apikey: key } });
  if (reply.status !== 200) missing.push({ column, status: reply.status, body: (await reply.text()).slice(0, 160) });
}

if (missing.length) {
  console.error(`القايمة فيها ${missing.length} عمود مش موجود على الحي:`);
  for (const row of missing) console.error(`  - ${row.column} (${row.status}) ${row.body}`);
  process.exit(1);
}
console.log(`تمام — ${columns.length} عمود في القايمة، وكلهم موجودين على الحي.`);
