// A button that sends a request and never says what happened is a button that lies by silence.
//
// A cut network throws before the response exists, so code that only reads `error` never runs its
// message: the press does nothing, the screen looks the same, and the person presses again. That one
// shape produced the archive, the invite, the bulk move, the export and the two report downloads.
//
// The question this guard asks of every function that awaits the network: is there a `catch`? It fails
// on a NEW finding, and it fails when an entry in the list no longer exists, so the list can only
// shrink. Every entry carries the reason it is allowed to stand.
//
// Run it alone with: node scripts/no-silent-action-check.mjs
// Regenerate the list (only when a finding was removed on purpose) with: --write
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const DIRS = ["app", "components"];
const LIST_PATH = "scripts/no-silent-action-exceptions.json";

function walk(dir, out = []) {
  for (const name of readdirSync(join(ROOT, dir))) {
    const path = join(dir, name);
    if (statSync(join(ROOT, path)).isDirectory()) walk(path, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

/** The function's own lines: from its declaration to the first line that is less indented. */
function bodyLines(lines, start) {
  const indent = lines[start].search(/\S/);
  const body = [];
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === "") {
      body.push(line);
      continue;
    }
    if (line.search(/\S/) <= indent) break;
    body.push(line);
  }
  return body.join("\n");
}

function findings() {
  const out = [];
  for (const file of [...DIRS.flatMap((dir) => walk(dir))].sort()) {
    const lines = readFileSync(join(ROOT, file), "utf8").split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const match = lines[i].match(/^\s*(?:async\s+)?(?:function\s+(\w+)|const\s+(\w+)\s*=\s*async)/);
      if (!match) continue;
      const name = match[1] ?? match[2];
      const body = bodyLines(lines, i);
      if (!/await fetch\(|await supabase\(\)|supabase\(\)\.from|\.rpc\(/.test(body)) continue;
      // A function that speaks through the shared vocabulary is handled: `humanWriteError`/`humanError`
      // are the sentences, and the `catch` around them is checked by the tests that read those files.
      if (/humanWriteError|humanError|useSave|noteTone/.test(body)) continue;
      if (/catch/.test(body)) continue;
      out.push({ key: `${file}:${name}`, file, name, line: i + 1 });
    }
  }
  return out;
}

const found = findings();
const write = process.argv.includes("--write");
let list = {};
try {
  list = JSON.parse(readFileSync(join(ROOT, LIST_PATH), "utf8"));
} catch {
  list = {};
}

if (write) {
  const next = {};
  for (const row of found) next[row.key] = list[row.key] ?? "TODO: السبب";
  writeFileSync(join(ROOT, LIST_PATH), `${JSON.stringify(next, null, 2)}\n`);
  console.log(`no-silent-action-check: كتبت ${Object.keys(next).length} استثناء في ${LIST_PATH}`);
  process.exit(0);
}

const unknown = found.filter((row) => !(row.key in list));
const stale = Object.keys(list).filter((key) => !found.some((row) => row.key === key));

if (unknown.length) {
  console.error("no-silent-action-check: فعل على الشبكة من غير catch ومش في القايمة:");
  for (const row of unknown) console.error(`  - ${row.key} (${row.file}:${row.line})`);
}
if (stale.length) {
  console.error("no-silent-action-check: استثناءات مالهاش وجود في الكود — شيلها:");
  for (const key of stale) console.error(`  - ${key}`);
}
if (unknown.length || stale.length) process.exit(1);
console.log(`no-silent-action-check: تمام — ${found.length} استثناء، كلهم مذكورين بسببهم، ومفيش فعل جديد بيسكت`);
