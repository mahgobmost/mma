#!/usr/bin/env node
// الصفحة والسكربت وpackage.json لازم يقولوا نفس الكلام.
//
// الحارس ده بيمنع أسوأ حاجة في مسار الترقية: توثيق بيوصف بوابات مش اللي بتشتغل فعلاً. لو حد
// شال حارس من `check` أو غيّر اسم السكربت أو شال قاعدة `ab4ba0cf` من الصفحة، الحارس بيفشل.
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const pkg = JSON.parse(read("package.json"));
const script = read("scripts/promote.sh");
const doc = read("docs/ops/environments.md");

const problems = [];
const need = (condition, message) => { if (!condition) problems.push(message); };

// ١) البوابات اللي السكربت بيشغّلها هي اللي في package.json
need(pkg.scripts && typeof pkg.scripts.check === "string", "package.json مفيهوش سكربت check");
need(/npm run check/.test(script), "promote.sh مابيشغّلش npm run check");
need(/--ci\)/.test(script), "promote.sh مفيهوش --ci — مفيش فرق بين بوابات CI والبوابات المحلية");
need(/ENV_INCOMPLETE/.test(script), "promote.sh مابيفرّقش بين كود غلط وبيئة ناقصة");
need(/set -euo pipefail/.test(script), "promote.sh من غير set -euo pipefail — أي فشل هيعدّي");

// ٢) السكربت مابيدفعش ومابينشرش بنفسه
need(!/^\s*git push\b/m.test(script), "promote.sh بيدفع بنفسه — الدفع بإيد اللي بيدفع");
need(!/^\s*npx wrangler deploy\b/m.test(script), "promote.sh بينشر بنفسه");

// ٣) الصفحة بتقول المسار والحدود
for (const phrase of ["branch → QA project → البوابات خضرا → main → production", "ab4ba0cf", "qa-store-complete", "/api/build", "البيئة ناقصة"]) {
  need(doc.includes(phrase), `الصفحة ناقصة: ${phrase}`);
}

// ٤) الصفحة بتسمّي السكربت اللي بيشغّل البوابات
need(doc.includes("scripts/promote.sh"), "الصفحة مش بتسمّي scripts/promote.sh");

if (problems.length) {
  console.error("مسار الترقية مش متسق:");
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}
console.log("مسار الترقية متسق: السكربت والصفحة وpackage.json بيقولوا نفس الكلام.");
