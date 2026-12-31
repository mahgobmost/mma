// A write that returns no row did not happen.
//
// A Supabase insert refused by a policy comes back with no error and no row. Code that reads only
// `error` reports success for a write that never landed, and nothing in the build, the types or the
// tests notices. That one shape produced four of a day's faults: «اتحفظت» on a settings screen that
// saved nothing, an order with no lines, a run record missing while the playground looked fine, and a
// tracker row absent from a parcel's trail.
//
// This guard asks one question of every write in the app: does the code check that a row came back?
// It fails on a NEW finding, and it fails when an entry in the list no longer exists in the code, so
// the list can only shrink. Every entry carries the reason it is allowed to stand.
//
// The chain is read from the syntax tree, not from the text: a comment in the middle of a chain, a
// wrapped argument list, a template literal with a regex in it or a nested `.map()` used to make a
// text scan report healthy code as a violation. The compiler already knows where the chain ends.
//
// Run it alone with: node scripts/silent-write-check.mjs
// Regenerate the list (only when a finding was removed on purpose) with: --write
import { readFileSync, writeFileSync } from "node:fs";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import ts from "typescript";

const ROOT = process.cwd();
const DIRS = ["app", "components", "lib"];
const LIST_PATH = "scripts/silent-write-exceptions.json";
const WRITES = new Set(["insert", "update", "upsert", "delete"]);

const skip = (file) => file.endsWith(".test.ts") || file.endsWith(".test.tsx") || file.includes("node_modules");

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const info = statSync(full);
    if (info.isDirectory()) walk(full, out);
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

/** The method names of the chain this call is the start of, following the parents upward. */
function chainMethods(call) {
  const methods = [];
  let node = call;
  for (;;) {
    const parent = node.parent;
    if (!parent || !ts.isPropertyAccessExpression(parent)) break;
    if (parent.expression !== node) break;
    const up = parent.parent;
    if (!up || !ts.isCallExpression(up) || up.expression !== parent) break;
    methods.push(parent.name.getText());
    node = up;
  }
  return methods;
}

function findings() {
  const found = [];
  for (const dir of DIRS) {
    for (const full of walk(join(ROOT, dir))) {
      const file = relative(ROOT, full).replace(/\\/g, "/");
      if (skip(file)) continue;
      const source = readFileSync(full, "utf8");
      const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
      const visit = (node) => {
        if (
          ts.isCallExpression(node) &&
          ts.isPropertyAccessExpression(node.expression) &&
          node.expression.name.text === "from" &&
          node.arguments.length === 1 &&
          ts.isStringLiteralLike(node.arguments[0])
        ) {
          const table = node.arguments[0].text;
          const methods = chainMethods(node);
          const wrote = methods.some((name) => WRITES.has(name));
          const readBack = methods.includes("select");
          if (wrote && !readBack) {
            const line = tree.getLineAndCharacterOfPosition(node.getStart()).line + 1;
            found.push({ key: `${file}:${line}`, table });
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(tree);
    }
  }
  return found;
}

const found = findings();
if (process.argv.includes("--write")) {
  const list = found.map((item) => ({ key: item.key, why: "لسه محتاج مراجعة" }));
  writeFileSync(LIST_PATH, `${JSON.stringify(list, null, 2)}\n`);
  console.log(`silent-write-check: كتبت ${list.length} مدخل في ${LIST_PATH}`);
  process.exit(0);
}

let listed = [];
try {
  listed = JSON.parse(readFileSync(LIST_PATH, "utf8"));
} catch {
  console.log(`silent-write-check: مفيش قايمة في ${LIST_PATH} — شغّل بـ--write مرة واحدة على الشجرة النهائية.`);
}
const allowed = new Set(listed.map((entry) => entry.key));
const missingReason = listed.filter((entry) => !entry.why || !String(entry.why).trim()).map((entry) => entry.key);
const fresh = found.filter((item) => !allowed.has(item.key));
const stale = listed.filter((entry) => !found.some((item) => item.key === entry.key)).map((entry) => entry.key);

if (missingReason.length) {
  console.log("silent-write-check: مدخلات في القايمة من غير سبب مكتوب — اكتب ليه ده استثناء:");
  for (const key of missingReason) console.log(`  ${key}`);
}
if (stale.length) {
  console.log("silent-write-check: مدخلات في القايمة مش موجودة في الكود — شيلها:");
  for (const key of stale) console.log(`  ${key}`);
}
if (fresh.length) {
  console.log("silent-write-check: كتابة مش بتقرا الصف اللي رجع (صفر صفوف = مافيش كتابة):");
  for (const item of fresh) console.log(`  ${item.key}  (${item.table})`);
}
const failed = missingReason.length + stale.length + fresh.length > 0;
console.log(
  failed
    ? `silent-write-check: فشل — ${fresh.length} جديد · ${stale.length} قديم مش موجود · ${missingReason.length} من غير سبب`
    : `silent-write-check: تمام — ${found.length} كتابة كلها بتقرا الصف اللي رجع أو مذكورة في القايمة بسببها`,
);
process.exit(failed ? 1 : 0);
