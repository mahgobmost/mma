// Does a database error reach a person in English?
//
// Supabase answers with the driver's own sentence — «Simulated network failure», «duplicate key value
// violates unique constraint». A screen that prints it raw is telling the merchant something true and
// useless, in a language they may not read. `lib/ui/error-text.ts` exists for this: `humanError` and
// `humanWriteError` map what they know and fall back to an Arabic sentence.
//
// This check counts the places that print `.error.message` without going through either. It reports by
// default and fails under --strict, so it can be fixed in batches without breaking the build meanwhile.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app", "components"];
const strict = process.argv.includes("--strict");
const HUMAN = /humanError\(|humanWriteError\(/;
const RAW = /\.error\.message|error\.message\b/;

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) files.push(path);
  }
};
for (const root of ROOTS) walk(root);

const screens = [];
const routes = [];
for (const file of files) {
  const lines = readFileSync(file, "utf8").split("\n");
  lines.forEach((line, index) => {
    if (!RAW.test(line) || HUMAN.test(line)) return;
    if (line.trim().startsWith("//") || line.trim().startsWith("*")) return;
    // Reading the message is not printing it: a guard looking for a constraint name, a console line for
    // the developer, or a log line is not what a merchant sees.
    if (/\.includes\(|\.test\(|console\.|lastError/.test(line)) return;
    const at = `${file}:${index + 1}  ${line.trim().slice(0, 110)}`;
    // A route handler passing the driver's sentence to a caller is the same leak one layer down, but it
    // is a different fix (the route decides the sentence), so the two are counted apart.
    if (file.startsWith("app/api/")) routes.push(at);
    else screens.push(at);
  });
}

const report = (title, list) => {
  console.log(`\n${title}: ${list.length}`);
  for (const item of list.slice(0, 40)) console.log("  " + item);
  if (list.length > 40) console.log(`  … و${list.length - 40} كمان`);
};
console.log(`raw-error-check: ${files.length} ملف اتفحص`);
report("شاشة بتطبع رسالة الخطأ الخام", screens);
report("راوت بيرجّع رسالة الخطأ الخام", routes);
const total = screens.length + routes.length;
console.log(`\nالإجمالي: ${total}`);
if (strict && total > 0) {
  console.log("\n--strict: فشل — فيه رسالة خطأ خام بتوصل لإنسان.");
  process.exit(1);
}
