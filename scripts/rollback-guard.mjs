// A destructive rollback is not a command you run by accident.
//
// `supabase/rollbacks/destructive/` holds the rollbacks that drop a table with real rows in it. This
// script does two things: as a check (the default, run from `npm run check`) it fails when one of those
// files has lost its `-- DESTRUCTIVE:` warning line; as a runner (`--run <file>`) it refuses to proceed
// without an explicit `--i-know-this-deletes-data`.
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const DIR = "supabase/rollbacks";
const DESTRUCTIVE_DIR = join(DIR, "destructive");
const MARK = "-- DESTRUCTIVE:";
const args = process.argv.slice(2);
const runIndex = args.indexOf("--run");
const confirmed = args.includes("--i-know-this-deletes-data");

if (runIndex >= 0) {
  const target = args[runIndex + 1] ?? "";
  if (!target) {
    console.error("rollback-guard: --run needs a file path.");
    process.exit(1);
  }
  const isDestructive = target.includes("destructive/");
  const body = existsSync(target) ? readFileSync(target, "utf8") : "";
  const dropsTable = /drop table/i.test(body);
  if ((isDestructive || dropsTable) && !confirmed) {
    console.error(
      `rollback-guard: refused — ${target} drops a table. This is not a routine rollback: it needs a backup and a decision. ` +
        "If that decision is made, re-run with --i-know-this-deletes-data.",
    );
    process.exit(1);
  }
  console.log(`rollback-guard: ${target} is allowed to run. Nothing was executed here — run it with psql.`);
  process.exit(0);
}

const problems = [];

// A rollback file is a list of statements. The transaction belongs to whoever runs it: a file that ends
// in `commit` committed a test run to production once, and two minutes of that is two minutes too many.
const TRANSACTION = /^\s*(begin|commit)\s*;\s*$/i;
for (const path of [...readdirSync(DIR).filter((n) => n.endsWith(".sql")).map((n) => join(DIR, n)),
                     ...(existsSync(DESTRUCTIVE_DIR) ? readdirSync(DESTRUCTIVE_DIR).filter((n) => n.endsWith(".sql")).map((n) => join(DESTRUCTIVE_DIR, n)) : [])]) {
  const body = readFileSync(path, "utf8");
  if (body.split("\n").some((line) => TRANSACTION.test(line))) {
    problems.push(`${path} — opens or closes its own transaction; wrap it from outside`);
  }
}
const files = existsSync(DESTRUCTIVE_DIR) ? readdirSync(DESTRUCTIVE_DIR).filter((name) => name.endsWith(".sql")) : [];
for (const name of files) {
  const path = join(DESTRUCTIVE_DIR, name);
  const body = readFileSync(path, "utf8").trimStart();
  if (!body.startsWith(MARK)) problems.push(`${path} — the ${MARK} line is missing`);
  else if (!/drop table/i.test(body)) problems.push(`${path} — marked destructive but drops no table`);
}

// The rule is one line, not a table of row counts: a rollback that drops a table is destructive by
// nature — an empty table today can hold rows tomorrow — so it belongs in `destructive/`. A file that
// drops one and stayed behind is a failure, because the next person reading the folder will run it.
const topLevel = readdirSync(DIR).filter((name) => name.endsWith(".sql"));
const dropsOutside = topLevel.filter((name) => /drop table/i.test(readFileSync(join(DIR, name), "utf8")));
for (const name of dropsOutside) {
  problems.push(`${join(DIR, name)} — drops a table and is not in destructive/`);
}

console.log(`rollback-guard: ${files.length} ملف في destructive/ · ${dropsOutside.length} ملف برّا بيدروب جداول`);
if (dropsOutside.length) console.log("  برّا destructive/: " + dropsOutside.join(" · "));
if (problems.length) {
  console.error("\nrollback-guard: فشل");
  for (const problem of problems) console.error("  " + problem);
  process.exit(1);
}
