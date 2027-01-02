#!/usr/bin/env node
// نتيجة semgrep تقرا بالعين، مش بـexit code.
//
// ليه: خطوة semgrep في CI كانت بتفشل بـexit 1 من غير أي finding في الـannotation — `--quiet`
// بيخفي المخرجات، والـannotation بيقول «Process completed with exit code 1» وبس. فاللي بيشوف
// الأحمر مش عارف هو finding ولا عطل في الصورة نفسها.
//
// الاستخدام: semgrep … --json > semgrep.json ; node scripts/semgrep-report.mjs semgrep.json
// الخروج: 0 = مفيش findings · 1 = فيه findings (ومطبوعين بالسطر) · 2 = الملف مش موجود/مش JSON.
import { readFileSync } from "node:fs";

const path = process.argv[2] ?? "semgrep.json";
let parsed;
try {
  parsed = JSON.parse(readFileSync(path, "utf8"));
} catch (error) {
  console.error(`مش قادر أقرا نتيجة semgrep من ${path}: ${error.message}`);
  process.exit(2);
}

const results = Array.isArray(parsed.results) ? parsed.results : [];
if (results.length === 0) {
  console.log("semgrep: مفيش findings.");
  process.exit(0);
}

console.error(`semgrep: ${results.length} finding`);
for (const finding of results.slice(0, 40)) {
  const where = `${finding.path}:${finding.start?.line ?? "?"}`;
  const rule = String(finding.check_id ?? "").split(".").slice(-1)[0] || finding.check_id;
  const message = String(finding.extra?.message ?? "").split("\n")[0].slice(0, 140);
  console.error(` - ${where} · ${rule} · ${message}`);
}
if (results.length > 40) console.error(` … و${results.length - 40} كمان`);
process.exit(1);
