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
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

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
//
// The list is discovered from the app tree, not typed by hand: a screen nobody added to a hand-written
// list is a screen that can break while the smoke stays green. Anything this file cannot hit — a route
// with a `[id]` in it — is printed and counted as skipped, with the reason, because a hole in the
// check is not a green check.
const APP_DIR = new URL("../app", import.meta.url).pathname;

/** Routes that need a method other than GET, and the ones the app only answers with a body. */
const METHODS = new Map([
  ["/api/run", "POST"],
  ["/api/jobs/tick", "POST"],
  ["/api/schedules/tick", "POST"],
  ["/api/landing/preview", "POST"],
  ["/api/landing/publish", "POST"],
  ["/api/landing/order", "POST"],
  ["/api/orders/status", "POST"],
  ["/api/analyze", "POST"],
  ["/api/copy", "POST"],
  ["/api/competitors", "POST"],
  ["/api/brand/autofill", "POST"],
  ["/api/brain/generate", "POST"],
  ["/api/search/probe", "POST"],
  ["/api/model/probe", "POST"],
  ["/api/playground", "POST"],
  ["/api/layers", "POST"],
  ["/api/chain", "POST"],
  ["/api/report", "GET"],
]);

/**
 * The routes the owner asked to compare first, with the method the app answers. They stay written out
 * because `lib/repo-invariants.test.ts` reads them: every GET here must have a page and every API path
 * a route file. The discovery below adds everything else the app has.
 */
const CURATED = [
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

/** The order the curated routes come in first, so a baseline recorded earlier keeps its keys. */
const FIRST = ["/", "/studio", "/dashboard", "/ceo", "/plan", "/queue", "/obs", "/flags", "/agents"];

function walk(dir, found = []) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path, found);
    else found.push(path);
  }
  return found;
}

function discover() {
  const pages = [];
  const routes = [];
  const skipped = [];
  for (const file of walk(APP_DIR)) {
    const relative = file.slice(APP_DIR.length).replace(/\/page\.tsx$|\/route\.ts$/, "");
    if (!/\/(page\.tsx|route\.ts)$/.test(file)) continue;
    const segments = relative.split("/").filter(Boolean);
    if (segments.some((segment) => segment.startsWith("[") || segment.startsWith("..."))) {
      skipped.push({ path: `/${segments.join("/")}`, reason: "مسار متغيّر — محتاج id، فمش بيتقاس من غير واحد" });
      continue;
    }
    const url = `/${segments.join("/")}`;
    if (file.endsWith("page.tsx")) pages.push(url);
    else routes.push(url);
  }
  return { pages: pages.sort(), routes: routes.sort(), skipped };
}

const discovered = discover();
const seen = new Set();
const ROUTES = [];

function add(method, path) {
  const key = `${method} ${path}`;
  if (seen.has(key)) return;
  seen.add(key);
  ROUTES.push([method, path]);
}

// A published landing page is the one route a visitor actually sees, so it is compared too when an
// id is given: `--landing-id <id>`.
if (landingId) add("GET", `/l/${landingId}`);
for (const [method, path] of CURATED) add(method, path);
for (const path of FIRST) if (discovered.pages.includes(path)) add("GET", path);
for (const path of discovered.pages) add("GET", path);
for (const path of discovered.routes) add(METHODS.get(path) ?? "GET", path);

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

if (discovered.skipped.length && !asJson) {
  console.log(`\nمش بيتقاس (${discovered.skipped.length}) — كل واحد بسببه:`);
  for (const item of discovered.skipped) console.log(`  ${item.path}: ${item.reason}`);
}

if (record) {
  await writeFile(baselinePath, JSON.stringify({ routes: results, skipped: discovered.skipped }, null, 2));
  console.log(`\nbaseline written: ${baselinePath.pathname}`);
  process.exit(0);
}

if (!existsSync(baselinePath)) {
  console.error("\nمفيش baseline. شغّل بـ--record الأول.");
  process.exit(2);
}

const recorded = JSON.parse(await readFile(baselinePath, "utf8"));
// Older baselines were a flat map of route → result; newer ones carry the skipped list beside it.
const baseline = recorded.routes ?? recorded;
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
  if (asJson) console.log(JSON.stringify({ ok: false, compared: Object.keys(results).length, skipped: discovered.skipped, diffs, results }, null, 2));
  console.error(`\nفشل: ${diffs.length} راوت اتغيّر سلوكه. الـguard يتشال.`);
  for (const diff of diffs) console.error(`  ${diff}`);
  process.exit(1);
}
if (asJson) {
  console.log(JSON.stringify({ ok: true, compared: Object.keys(results).length, skipped: discovered.skipped, results }, null, 2));
} else {
  console.log(`\nتمام: ${Object.keys(results).length} راوت زي ما كان · ${discovered.skipped.length} مسار متغيّر مش بيتقاس (بسببه). الـguard ينفع يتفعّل.`);
}
