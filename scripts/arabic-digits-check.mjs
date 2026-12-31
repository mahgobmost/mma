// No Arabic-Indic digits reach the screen.
//
// The product prints one shape of number everywhere: Latin. `lib/text/digits.ts` says why — the shop
// prints 450, the dashboard prints 450, and a screen that says ٤٥٠ next to one that says 450 is two
// products wearing one name. The function that normalises them is named `toArabicDigits` for history,
// but it answers with Latin digits, and a number typed as ٩٠ in a sentence bypasses it entirely.
//
// So this check looks for the shape that must not appear: U+0660–U+0669, in any string a person could
// read. It skips its own subject — `lib/text/digits.ts` holds those characters on purpose, to convert
// them — and tests, which may spell them out.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components", "lib"];
// The converter holds these characters to turn them into Latin, and a test or a fixture is not a
// screen: neither is a place this rule should reach.
const ALLOWED = new Set(["lib/text/digits.ts"]);
const NOT_A_SCREEN = (file) => /\.test\.(ts|tsx)$/.test(file) || /^lib\/runs\/fixtures\.ts$/.test(file);
// Code that reads Arabic-Indic digits has to spell them out: these detect or normalise a shopper's
// own typing, so the characters are the subject, not the label.
const DETECTS_INPUT = new Set([
  "lib/brand/autofill.ts", "lib/brand/inputs.ts", "lib/copy/guard.ts", "lib/corpus/index.ts",
  "lib/landing/slug.ts", "lib/plan/plan.ts", "lib/runs/proposals.ts", "lib/runs/tagging.ts", "lib/store/track.ts",
  "lib/landing/datetime.ts", "lib/landing/render-options.ts",
]);
const strict = process.argv.includes("--strict");

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(ts|tsx)$/.test(name)) files.push(path);
  }
};
for (const root of ROOTS) walk(root);

const ARABIC_INDIC = /[\u0660-\u0669]/;
const findings = [];

for (const file of files) {
  if (ALLOWED.has(file) || NOT_A_SCREEN(file) || DETECTS_INPUT.has(file)) continue;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    if (!ARABIC_INDIC.test(line)) return;
    const trimmed = line.trim();
    // A comment is not on the screen.
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
    findings.push(`${file}:${index + 1}  ${trimmed.slice(0, 120)}`);
  });
}

console.log(`arabic-digits-check: ${files.length} ملف اتفحص · أرقام عربي-هندي: ${findings.length}`);
for (const item of findings.slice(0, 60)) console.log("  " + item);
if (findings.length > 60) console.log(`  … و${findings.length - 60} كمان`);

if (strict && findings.length > 0) {
  console.log("\n--strict: فشل — فيه أرقام عربي-هندي في نص بيوصل للشاشة. الشكل المعتمد لاتيني.");
  process.exit(1);
}
