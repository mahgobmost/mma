// A write nobody checks.
//
// Supabase answers a write that a row-level policy refused with no rows and no error. The route then
// reports success, the screen shows the new state, and the row never changed: the job that was marked
// done runs again, the subscription the browser thinks it made never buzzes, the benchmark score that
// was "recorded" is missing from the history. `.select()` after the write is what turns that silence
// into a value the route can test, so every write in these areas has to carry one.
//
// This reads the routes and libraries themselves, because the write added tomorrow is exactly the one
// nobody will remember to check.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

// The areas this test owns. A new route in one of them is covered the day it lands.
const AREAS = [
  "app/api/agents",
  "app/api/jobs",
  "app/api/schedules",
  "app/api/plugins",
  "app/api/push",
  "app/api/benchmark",
  "app/experiments",
  "lib/jobs",
  "lib/push",
  "lib/plugins",
  "lib/ai",
  "lib/orders",
];

// Writes that are allowed to come back with no rows, because "already in that state" is success:
//   push/dispatch — removing a subscription the push service already reported gone (a second worker
//   removed it first), and stamping an alert as sent that another tick already stamped. Both are
//   idempotent retries, and failing them would fail a dispatch that did its job.
const IDEMPOTENT: Array<{ file: string; match: string; why: string }> = [
  { file: "lib/push/dispatch.ts", match: 'from("push_subscriptions").delete()', why: "الاشتراك ماتشالش قبل كده" },
  { file: "lib/push/dispatch.ts", match: 'from("notifications").update({ sent_at', why: "التنبيه اتعلّم قبل كده" },
];

function files(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const path = join(d, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith(".ts") && !name.endsWith(".test.ts")) out.push(path);
    }
  };
  walk(join(root, dir));
  return out;
}

/** Every write call in the file, with the text of its whole statement. */
function writes(source: string): Array<{ kind: string; statement: string; line: number }> {
  const lines = source.split("\n");
  const found: Array<{ kind: string; statement: string; line: number }> = [];
  lines.forEach((line, index) => {
    const call = line.match(/\.(insert|update|upsert|delete)\s*\(/);
    if (!call) return;
    // The statement ends at the first line that closes it with a semicolon; a chained `.select()` may
    // sit on the closing line or on one of its own before it.
    const parts: string[] = [];
    for (let at = index; at < lines.length && at < index + 120; at += 1) {
      const current = lines[at] ?? "";
      parts.push(current);
      if (/;\s*$/.test(current) || /;\s*\/\//.test(current)) break;
    }
    found.push({ kind: call[1] ?? "", statement: parts.join("\n"), line: index + 1 });
  });
  return found;
}

describe("كل كتابة بتتأكد", () => {
  it("كل insert/update/upsert/delete في النطاق وراه .select() — الكتابة اللي الصلاحية رفضتها بترجع صفر صفوف وبلا خطأ", () => {
    const silent: string[] = [];
    for (const area of AREAS) {
      for (const file of files(area)) {
        const relative = file.slice(root.length + 1);
        for (const write of writes(readFileSync(file, "utf8"))) {
          if (/\.select\s*\(/.test(write.statement)) continue;
          const excused = IDEMPOTENT.some((item) => item.file === relative && write.statement.includes(item.match));
          if (excused) continue;
          silent.push(`${relative}:${write.line}  ${write.kind}`);
        }
      }
    }
    expect(silent).toEqual([]);
  });

  it("الاستثناءات نفسها لسه موجودة — استثناء لكتابة اتشالت بيخفي الكتابة اللي بعدها", () => {
    for (const item of IDEMPOTENT) {
      const source = readFileSync(join(root, item.file), "utf8");
      expect(source, `${item.file}: ${item.why}`).toContain(item.match);
    }
  });

  it("صفر صفوف راجعة من كتابة مش استثناء بتتقال — الكود بيفرّق بين صف رجع ومفيش صف", () => {
    // The three places a zero-row answer is a state a person has to hear about, read as source: the
    // job that could not close, the agent whose version was refused, the subscription that did not
    // land. Each one answers with a code the screen can print, not with `ok: true`.
    const expectations: Array<{ file: string; contains: string[] }> = [
      { file: "app/api/jobs/tick/route.ts", contains: ["job_close_failed", "الشغلانة اتنفذت بس حالتها ماتكتبتش"] },
      { file: "app/api/agents/route.ts", contains: ["version_failed", "نسخة البرومت ماتكتبتش"] },
      { file: "app/api/push/subscribe/route.ts", contains: ["store_refused", "الاشتراك ماتسجلش"] },
      { file: "app/api/plugins/route.ts", contains: ["update_refused", "الإضافة ماتغيّرتش"] },
      { file: "app/api/benchmark/run/route.ts", contains: ["benchmark_write_failed"] },
      { file: "app/experiments/page.tsx", contains: ["التجربة ماتسجلتش", "النسخة ماتسجلتش", "الأرقام ماتسجلتش", "الحكم ماتسجلش"] },
    ];
    for (const expectation of expectations) {
      const source = readFileSync(join(root, expectation.file), "utf8");
      for (const needle of expectation.contains) {
        expect(source, `${expectation.file} لازم يحتوي «${needle}»`).toContain(needle);
      }
    }
  });
});
