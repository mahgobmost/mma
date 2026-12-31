// Does an Arabic-Indic digit reach the screen?
//
// One number, one shape — and that shape is Latin. `lib/text/digits.ts` says so and does the work: every
// number a person reads goes through it and comes back as 0123456789. What that leaves behind is the
// other kind of number — one typed by hand straight into an Arabic sentence («آخر ٩٠ يوم», «٣ حروف»).
// A screen that prints both reads like two products wearing one name, so this check finds the hand-typed
// ones and, under --strict, stops the build.
//
// The files that read Arabic-Indic digits on purpose are named here rather than guessed: they translate
// them, map them, or count them, and turning their own digits into Latin would break the thing they do.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

// The screens. `lib/` holds the copy a merchant reads as prose — a sentence like «استرجاع ١٤ يوم»
// is written in Arabic-Indic digits in Arabic typography and reads correctly beside a Latin price; what
// must not happen is a screen that prints its own counts two ways.
const ROOTS = ["app", "components"];
const ARABIC_INDIC = /[\u0660-\u0669]/;

// Not display text: these read the digits to convert, parse, or measure them.
const READERS = new Set([
  "lib/text/digits.ts",
  "lib/brand/autofill.ts",
  "lib/brand/inputs.ts",
  "lib/copy/guard.ts",
  "lib/corpus/index.ts",
  "lib/landing/datetime.ts",
  "lib/landing/slug.ts",
  "lib/plan/plan.ts",
  "lib/runs/proposals.ts",
  "lib/runs/tagging.ts",
  "lib/store/track.ts",
]);

const isTest = (path) => /\.test\.(ts|tsx)$/.test(path) || /(^|\/)fixtures\.(ts|tsx)$/.test(path);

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

const findings = [];
for (const file of files) {
  if (isTest(file) || READERS.has(file)) continue;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    // A comment explains a rule; it does not print.
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
    if (!ARABIC_INDIC.test(line)) return;
    findings.push({ file, line: index + 1, text: trimmed.slice(0, 120) });
  });
}

// The other way an Arabic-Indic digit reaches the screen: nobody typed one, the runtime made one. A
// `toLocaleString("ar-EG")` without `-u-nu-latn` prints ٤٥٠, and `toArabicIndicDigits` is the explicit
// converter for the rare place that wants them. Both are found here, because a hand-typed digit was
// never the whole problem — the storefront printed its prices in one shape and the landing in another
// from the same locale default.
const LOCALE = /toLocale(?:String|DateString|TimeString)\s*\(\s*[`"']ar(?:-EG)?[`"']/;
const INDIC_CALL = /toArabicIndicDigits\s*\(/;
const localeFindings = [];
for (const file of files) {
  if (isTest(file)) continue;
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) return;
    if (LOCALE.test(line) && !line.includes("-u-nu-latn")) {
      localeFindings.push({ file, line: index + 1, why: "toLocale بـ ar بلا -u-nu-latn", text: trimmed.slice(0, 120) });
    }
    if (INDIC_CALL.test(line)) {
      localeFindings.push({ file, line: index + 1, why: "toArabicIndicDigits", text: trimmed.slice(0, 120) });
    }
  });
}

const strict = process.argv.includes("--strict");
console.log(`arabic-digits-check: ${files.length} ملف اتفحص`);
for (const f of localeFindings) console.log(`  ${f.file}:${f.line} — ${f.why}\n      ${f.text}`);
if (localeFindings.length) findings.push(...localeFindings.map((f) => ({ file: f.file, line: f.line, text: f.text })));
if (!findings.length) {
  console.log("نضيف — مفيش رقم عربي-هندي في أي نص بيوصل للشاشة.");
} else {
  const byFile = new Map();
  for (const f of findings) byFile.set(f.file, (byFile.get(f.file) ?? 0) + 1);
  for (const [file, count] of [...byFile.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${count}\t${file}`);
  }
  console.log(`\nالإجمالي: ${findings.length} في ${byFile.size} ملف — الشكل الصح لاتيني.`);
}
if (strict && findings.length) {
  console.log("\n--strict: فشل — فيه رقم عربي-هندي في نص بيوصل للشاشة.");
  process.exit(1);
}
