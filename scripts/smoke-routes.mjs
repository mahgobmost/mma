// The smoke test the owner asked for before the gateway guard may be turned on.
//
// It hits every route that matters and records the status each one returns. Run it once with
// --record to write the baseline, deploy, then run it again with GATEWAY_GUARD=on and compare: every
// route must return what it returned before. A single difference means the guard stays off.
//
//   node scripts/smoke-routes.mjs --record --base https://mma.mahgobmost.workers.dev
//   node scripts/smoke-routes.mjs            --base https://mma.mahgobmost.workers.dev
//
// Options: --landing-id <id> compares a published landing page too, and --json prints a machine-readable
// summary for CI. A route that was in the baseline and is no longer compared counts as a failure, not
// as a pass: a hole in the check is not a green check.
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";

const args = process.argv.slice(2);
const baseIndex = args.indexOf("--base");
const base = baseIndex >= 0 ? args[baseIndex + 1] : "https://mma.mahgobmost.workers.dev";
const record = args.includes("--record");
const asJson = args.includes("--json");
const landingIndex = args.indexOf("--landing-id");
const landingId = landingIndex >= 0 ? args[landingIndex + 1] : null;
const baselinePath = new URL("./smoke-baseline.json", import.meta.url);

// Pages are GET; API routes are hit with the method the app uses. No body and no token: an
// unauthenticated call is exactly what the smoke should compare, because it must not start 500ing.
const ROUTES = [
  // A published landing page is the one route a visitor actually sees, so it is compared too when an
  // id is given: `--landing-id <id>`.
  ...(landingId ? [["GET", `/l/${landingId}`]] : []),
  ["GET", "/"],
  ["GET", "/studio"],
  ["GET", "/dashboard"],
  ["GET", "/ceo"],
  ["GET", "/plan"],
  ["GET", "/queue"],
  ["GET", "/obs"],
  ["GET", "/flags"],
  ["GET", "/agents"],
  ["GET", "/assets"],
  ["GET", "/schedules"],
  ["GET", "/org"],
  ["GET", "/ui"],
  ["GET", "/reasoning"],
  ["GET", "/workflow"],
  ["GET", "/dsl"],
  ["GET", "/clients"],
  ["GET", "/team"],
  ["GET", "/onboarding"],
  ["GET", "/peers"],
  ["GET", "/ab"],
  ["GET", "/plugins"],
  ["GET", "/api/version"],
  ["POST", "/api/run"],
  ["POST", "/api/jobs/tick"],
  ["POST", "/api/schedules/tick"],
  ["POST", "/api/landing/preview"],
  ["POST", "/api/landing/publish"],
  ["POST", "/api/landing/order"],
  ["GET", "/api/landing/templates"],
];

async function hit(method, path) {
  const started = Date.now();
  try {
    const response = await fetch(`${base}${path}`, { method, redirect: "manual" });
    return { status: response.status, ms: Date.now() - started };
  } catch (error) {
    return { status: 0, ms: Date.now() - started, error: String(error) };
  }
}

const results = {};
for (const [method, path] of ROUTES) {
  const key = `${method} ${path}`;
  results[key] = await hit(method, path);
  if (!asJson) console.log(`${String(results[key].status).padStart(4)} ${key} ${results[key].ms}ms`);
}

if (record) {
  await writeFile(baselinePath, JSON.stringify(results, null, 2));
  console.log(`\nbaseline written: ${baselinePath.pathname}`);
  process.exit(0);
}

if (!existsSync(baselinePath)) {
  console.error("\nمفيش baseline. شغّل بـ--record الأول.");
  process.exit(2);
}

const baseline = JSON.parse(await readFile(baselinePath, "utf8"));
const diffs = [];
for (const key of Object.keys(results)) {
  const before = baseline[key]?.status;
  const after = results[key].status;
  if (before !== after) diffs.push(`${key}: ${before} → ${after}`);
}
// A route that was in the baseline and is no longer compared is a hole in the check, not a pass.
for (const key of Object.keys(baseline)) {
  if (!(key in results)) diffs.push(`${key}: كان في الأساس ومش بيتقاس دلوقتي`);
}

if (diffs.length > 0) {
  if (asJson) console.log(JSON.stringify({ ok: false, compared: Object.keys(results).length, diffs, results }, null, 2));
  console.error(`\nفشل: ${diffs.length} راوت اتغيّر سلوكه. الـguard يتشال.`);
  for (const diff of diffs) console.error(`  ${diff}`);
  process.exit(1);
}
if (asJson) {
  console.log(JSON.stringify({ ok: true, compared: Object.keys(results).length, results }, null, 2));
} else {
  console.log(`\nتمام: ${Object.keys(results).length} راوت زي ما كان. الـguard ينفع يتفعّل.`);
}
