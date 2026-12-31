// Every screen that can be empty has to say so in Arabic.
//
// A list with no rows that renders as a blank card, a bare table header or a «0» reads like a broken
// screen: the merchant cannot tell "nothing yet" from "it did not load". `EmptyState` exists for this.
// This script lists the screens that render a list or a table and never reach for it, and does not
// fail the build — each one needs its own sentence.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const roots = ["app", "components"];
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".next") continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.tsx$/.test(name)) files.push(path);
  }
};
for (const root of roots) walk(root);

// A screen that renders a collection: a table, or a `.map(` over rows.
const RENDERS_ROWS = /<Table|\.map\(\(/;
// Anything that reads as an empty state, in the app's own words.
const EMPTY = /EmptyState|مفيش|لا يوجد|مش موجود|فاضية|فاضى|فاضي|لسه مفيش/;

// A screen, not a building block: it reads its own rows. A card, an icon set or a header renders
// nothing a merchant could find empty, and listing those buries the real ones.
const READS_ROWS = /\.from\(|fetch\(/;

const missing = [];
const ok = [];
const notAScreen = [];
for (const file of files) {
  const source = readFileSync(file, "utf8");
  if (!RENDERS_ROWS.test(source)) continue;
  if (!READS_ROWS.test(source)) {
    notAScreen.push(file);
    continue;
  }
  if (EMPTY.test(source)) ok.push(file);
  else missing.push(file);
}

console.log(`empty-state-check: ${files.length} ملف اتفحص · ${ok.length} شاشة فيها حالة فاضية · ${missing.length} شاشة بلا حالة فاضية · ${notAScreen.length} مكوّن مش شاشة`);
if (missing.length) {
  console.log("\nبلا حالة فاضية:");
  for (const file of missing) console.log("  " + file);
}
