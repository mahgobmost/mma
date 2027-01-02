#!/usr/bin/env node
// نفس فحص `every-write-checks-the-role.test.ts`، بس كأداة سطر أوامر: بتسمّي الراوتس على الشجرة اللي
// بتشتغل عليها، فتقدر تشغّلها على الحي بعد `git pull` وتاخد القايمة بالأسماء — من غير ما حد يخمّن.
//
//   node scripts/qa-write-routes.mjs
//   node scripts/qa-write-routes.mjs --json
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(process.cwd(), "app", "api");
const BASELINE = join(process.cwd(), "lib", "api", "workspace-write-baseline.json");

function routes(dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) routes(full, acc);
    else if (entry.name === "route.ts") acc.push(full);
  }
  return acc;
}

const allowed = existsSync(BASELINE) ? Object.keys(JSON.parse(readFileSync(BASELINE, "utf8"))) : [];
const found = [];

for (const file of routes(ROOT)) {
  const text = readFileSync(file, "utf8");
  const writes = ["POST", "PUT", "PATCH", "DELETE"].filter((method) =>
    new RegExp(`export (async )?function ${method}\\b`).test(text),
  );
  if (!writes.length) continue;
  // مين بينادي الراوت: عضو مسجّل. `callerOf` هو المسار الشائع، بس مش الوحيد — كتير من الراوتس بتاخد
  // التوكن من الهيدر وبتسأل `auth.getUser()` مباشرة. النسخة الأولى من السكربت كانت بتقف عند `callerOf`
  // وحدها، فطلّعت «صفر» على شجرة فيها ثمانية راوتس حقيقية: الراوتس اللي بتاخد العضوية وتمرّرها
  // لـ`resolveWorkspace` (عضوية بس، مش دور) كانت بتتخطّى من غير ما تتقرا أصلًا.
  const hasCaller = text.includes("callerOf(") || text.includes("auth.getUser()") || /bearer\s*\(/.test(text) || /headers\.get\(["']authorization["']\)/i.test(text);
  if (!hasCaller) continue;
  const asksRole =
    // `resolveWorkspace` **هي** فحص الدور: بتفلتر العضوية على `EDIT_ROLES = {owner, editor}` وبترفض
    // الـviewer بـ403 `workspace_read_only` (شوف `lib/api/workspace-choice.ts`). النسخة اللي مسكتش
    // `resolveWorkspace` طلّعت ثمانية راوتس سليمة كأنهم عيب — الفحص اللي بيفوت حماية حقيقية أسوأ من
    // فحص مش موجود، لأنه بيكسب ثقة كدبة.
    text.includes("resolveWorkspace(") ||
    text.includes("canEditWorkspace(") ||
    text.includes("editorOf(") ||
    text.includes("editorWorkspaceIds") ||
    // فحص الدور المكتوب جوّه الراوت بدل الـhelper — مقصود، وله رسالة بتقول للمستخدم دوره إيه.
    /role\s*(===|!==|==|!=)\s*["'](viewer|owner|editor|admin)["']/.test(text) ||
    /["'](viewer|owner)["']\s*(===|!==)/.test(text);
  if (asksRole) continue;
  const relative = file.slice(process.cwd().length + 1).split("\\").join("/");
  if (allowed.includes(relative)) continue;
  found.push({ route: relative, methods: writes });
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ offenders: found, count: found.length }, null, 2));
} else {
  console.log(`راوتس كتابة بلا فحص دور: ${found.length}`);
  for (const row of found) console.log(`  - ${row.route}  [${row.methods.join(",")}]`);
  if (found.length === 0) console.log("عدّى: كل راوت كتابة بيسأل عن الدور (أو مستثنى بسبب مكتوب).");
}
process.exit(found.length === 0 ? 0 : 1);
