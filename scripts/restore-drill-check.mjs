#!/usr/bin/env node
// التدريب والحارس والوثيقة لازم يقولوا نفس الأرقام.
//
// تدريب بيرجّع أرقام ومحدش بيقارنها = تدريب بيقول «نجح» وهو مش عارف. الحارس ده بيمنع كمان
// إن الوثيقة تفضل بأرقام قديمة بعد ما الأرقام المرجعية تتغير في السكربت.
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const script = read("scripts/restore-drill.sh");
const doc = read("docs/ops/restore.md");

const problems = [];
const need = (condition, message) => { if (!condition) problems.push(message); };

// ١) الأرقام المرجعية في السكربت
const expected = {};
for (const key of ["EXPECT_PUBLIC_TABLES", "EXPECT_AUTH_TABLES", "EXPECT_AUTH_USERS", "EXPECT_AUDIT_LOG", "EXPECT_LANDING_ORDERS"]) {
  const match = script.match(new RegExp(`${key}=(\\d+)`));
  if (!match) { problems.push(`السكربت ناقص ${key}`); continue; }
  expected[key] = match[1];
}

// ٢) الأرقام نفسها مكتوبة في الوثيقة (بالفواصل أو من غيرها)
const asText = (n) => Number(n).toLocaleString("en-US");
for (const [key, value] of Object.entries(expected)) {
  const plain = value;
  const grouped = asText(Number(value));
  need(doc.includes(plain) || doc.includes(grouped), `الوثيقة مش فيها رقم ${key} (${grouped})`);
}

// ٣) التدريب بيتقفل ويمسح في كل مسار خروج
need(/trap cleanup EXIT INT TERM/.test(script), "السكربت من غير trap على EXIT/INT/TERM — سيرفر مؤقت ممكن يفضل شغّال");
need(/pg_ctl.*-m immediate/.test(script), "السكربت مابيقفلش السيرفر بقفل فوري");
need(/rm -rf "\$WORK"/.test(script), "السكربت مابيمسحش مجلد العمل");

// ٤) التقرير JSON فيه المفاتيح المطلوبة
for (const key of ["public_tables", "auth_tables", "auth_users", "audit_log", "landing_orders", "seconds", "tolerated_errors"]) {
  need(script.includes(`"${key}"`), `الـJSON ناقص ${key}`);
}

// ٥) ١٧ مطلوبة، و16 مرفوضة برسالة
need(/MAJOR.*!=.*17|"17"/.test(script), "السكربت مابيتحققش من إصدار 17");
need(doc.includes("17"), "الوثيقة مش بتقول إن النسخة 17");

if (problems.length) {
  console.error("تدريب الاسترجاع مش متسق:");
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log("تدريب الاسترجاع متسق: السكربت والوثيقة على نفس الأرقام، والخروج منظّم.");
