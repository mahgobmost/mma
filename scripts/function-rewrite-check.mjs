// تعديل دالة موجودة في ميجريشن لازم يبدأ من **نص الدالة الحي** — مش من نسخة قديمة في الريبو.
//
// اللي حصل فعلًا (٢ يناير): ميجريشن كتبت `sales_report` من نسخة `0341` كانت في الريبو، والنسخة الحية
// كان فيها حارس عضوية (`0342`) وحقول (`0344`) مش موجودين في القديمة. لو اتطبقت، الدالة `security
// definer` الممنوحة لـ`authenticated` كانت بقت تقرا إيراد أي تاجر لأي مستخدم، وتقرير المبيعات كان
// بيرجع حقول ناقصة.
//
// القاعدة اللي الملف ده بيحرسها: الدوال المعرّفة قبل كده مسجّلة في `.function-rewrite-baseline`
// (حالة الريبو وقت ما الحارس اتكتب). أي ميجريشن جديد بيعيد تعريف دالة مسجّلة = فشل، ورسالته تقول
// يعمل إيه: يبعت التغيير لوكيل القاعدة بنص الدالة الحي بدل ما ينسخ نسخة محلية.
//
// استثناء مسجّل: ميجريشن بيضيف `create function` لدالة جديدة تمامًا — ده مش تعديل، وبيعدّي.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = join(process.cwd(), "supabase", "migrations");
const baselinePath = join(dir, ".function-rewrite-baseline");

if (!existsSync(dir)) {
  console.error("مفيش مجلد supabase/migrations — الحارس مش قادر يشتغل.");
  process.exit(1);
}

const files = readdirSync(dir)
  .filter((name) => name.endsWith(".sql") && !name.endsWith(".rollback.sql"))
  .sort();

const pattern = /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z0-9_]+)/gi;
const defined = new Map(); // function -> first file
const rewrites = []; // { file, fn, first }
for (const file of files) {
  const sql = readFileSync(join(dir, file), "utf8");
  for (const match of sql.matchAll(pattern)) {
    const fn = match[1].toLowerCase();
    if (defined.has(fn)) rewrites.push({ file, fn, first: defined.get(fn) });
    else defined.set(fn, file);
  }
}

if (!existsSync(baselinePath)) {
  console.error(
    [
      "مفيش ملف خط أساس لتعديلات الدوال (supabase/migrations/.function-rewrite-baseline).",
      "من غيره الحارس مش قادر يفرّق بين تعديل قديم وتعديل جديد — والملف بيتولّد من الشجرة الحالية مرة واحدة.",
    ].join("\n"),
  );
  process.exit(1);
}

const baseline = new Set(
  readFileSync(baselinePath, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#")),
);

const fresh = rewrites.filter(({ file, fn }) => !baseline.has(`${file}:${fn}`));

if (fresh.length) {
  console.error(`تعديل دالة موجودة في ${fresh.length} موضع — لازم يبدأ من نصها الحي:`);
  for (const { file, fn, first } of fresh) {
    console.error(`  ✗ ${file} بيعيد تعريف ${fn} (أول تعريف: ${first})`);
  }
  console.error(
    [
      "النسخة اللي في الريبو ممكن تكون قديمة، والحية فيها حراس أو حقول مش موجودين عندك.",
      "الحل: ابعت التغيير لوكيل القاعدة بنص الدالة الحي، وماتكتبش نسخة محلية من جسمها.",
      "ولو ده تعديل قديم اتسجّل غلط، ضيف سطره في .function-rewrite-baseline بسبب مكتوب.",
    ].join("\n"),
  );
  process.exit(1);
}

console.log(`function-rewrite-check: ${files.length} ميجريشن · ${rewrites.length} تعديل مسجّل · صفر تعديل جديد`);
