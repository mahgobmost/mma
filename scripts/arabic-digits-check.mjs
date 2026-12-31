// Does a number reach the screen in Latin digits?
//
// The app shows Arabic-Indic digits everywhere a merchant reads a count, a price or a date
// (`lib/text/digits.ts`). The exceptions are mistakes that look like one of three shapes:
//   - a locale that forces Latin digits (`ar-EG-u-nu-latn`, `en-US`);
//   - a literal number typed straight into JSX text;
//   - an interpolation of a number-ish value with no formatter around it.
// This script reports them; it does not fail the build, because the fix is a decision per screen.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components"];
// `/bi` prints Latin digits on purpose: its comment says the merchant compares those numbers with the
// orders screen and the exports, and two digit systems on one page is how a number gets misread.
const DELIBERATE = new Set([]);
// Two surfaces, two rules. The merchant's panel reads Arabic-Indic digits; the shop the customer sees
// keeps Latin ones, because a shopper reading a price is not a merchant reading a report. A finding is
// only a finding on the surface whose rule it breaks.
const SHOP = (file) => file.startsWith("app/s/") || file.startsWith("components/store/");
const strict = process.argv.includes("--strict");
// A code a human reads letter by letter stays Latin: a paper size, a SKU, a slug, a plugin key, a commit.
const TECHNICAL = /\bA[0-9]\b|SKU|slug|commit|\b[A-F0-9]{7,40}\b/;

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.tsx$/.test(name)) files.push(path);
  }
};
for (const root of ROOTS) walk(root);

const FORMATTER = /toArabicDigits|toArabicIndicDigits|toLocaleDateString|toLocaleString|toLocaleTimeString|egp\(|money\(|formatMoney|formatNumber|Intl\.NumberFormat/;
const LATIN_LOCALE = /(nu-latn|"en-US"|"en-GB"|"en")/;
const NUMERIC = /\.(length|count)\b|Number\(|\.toFixed\(|Math\.(round|floor|ceil)\(|\b(price|total|quantity|amount|spend|revenue|orders|days|weeks|minutes|percent)\b/;

const findings = { locale: [], literal: [], unformatted: [], allowed: [] };
const skipped = [];

for (const file of files) {
  const source = readFileSync(file, "utf8");
  const lines = source.split("\n");
  if (DELIBERATE.has(file)) {
    skipped.push(file);
    continue;
  }
  const shop = SHOP(file);
  lines.forEach((line, index) => {
    const at = `${file}:${index + 1}`;
    if (/toLocale(Date|Time)?String\(\s*[^)]*\)/.test(line) && LATIN_LOCALE.test(line) && !/toArabicDigits/.test(line)) {
      (shop ? findings.allowed : findings.locale).push(`${at}  ${line.trim().slice(0, 120)}`);
    }
    // Literal digits in a text node: `>` then Arabic text then `<`, with no braces in between.
    const text = line.match(/>([^<>{}]*\d[^<>{}]*)</);
    if (text && /[\u0600-\u06FF]/.test(text[1]) && !/[?&|]|https?:|px|rgba?\(/.test(text[1]) && !TECHNICAL.test(text[1])) {
      (shop ? findings.allowed : findings.literal).push(`${at}  ${text[1].trim().slice(0, 100)}`);
    }
    // A number printed as a child of a tag: the interpolation must sit after a `>` on the same line,
    // or be a line that is only an interpolation, which is how JSX splits a long expression.
    const looksLikeJsx = line.includes(">") || /^\s*\{[^}]*\}\s*$/.test(line);
    if (!looksLikeJsx) return;
    for (const match of line.matchAll(/\{([^{}]*)\}/g)) {
      const expr = match[1];
      if (!NUMERIC.test(expr)) continue;
      if (FORMATTER.test(expr)) continue;
      // Not a rendered value: an object literal, a type, a callback, a comment, or a choice between
      // things (a ternary picks a tone or a label; the number inside it is not what gets printed).
      if (/=>|function|^\s*\/\//.test(expr)) continue;
      if (/^\s*\{/.test(expr)) continue;
      if (/[:?]/.test(expr)) continue;
      if (/&&|\|\||===|!==|<|>/.test(expr)) continue;
      if (/:\s*(string|number|boolean|null|unknown|any|Record|Array)/.test(expr)) continue;
      if (/^\s*[a-zA-Z_]+\s*:/.test(expr)) continue;
      (shop ? findings.allowed : findings.unformatted).push(`${at}  {${expr.trim().slice(0, 100)}}`);
    }
  });
}

const report = (title, list) => {
  console.log(`\n${title}: ${list.length}`);
  for (const item of list.slice(0, 40)) console.log("  " + item);
  if (list.length > 40) console.log(`  … و${list.length - 40} كمان`);
};
console.log(`arabic-digits-check: ${files.length} ملف اتفحص`);
report("locale بيفرض أرقام لاتينية", findings.locale);
report("رقم مكتوب حرفيًا في نص JSX", findings.literal);
report("رقم في تعبير من غير formatter", findings.unformatted);
if (skipped.length) console.log(`\nمستثنى بقرار مكتوب: ${skipped.join(" · ")}`);
report("مسموح لاتيني (سطح المتجر)", findings.allowed);
const total = findings.locale.length + findings.literal.length + findings.unformatted.length;
console.log(`\nالإجمالي اللي لازم يتصلّح: ${total}`);
if (strict && total > 0) {
  console.log("\n--strict: فشل — فيه أرقام لاتينية في لوحة التاجر.");
  process.exit(1);
}
