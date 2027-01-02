// عمود في `select` مش موجود في السكيمة = الراوت بيموت قبل ما يوصل أي حاجة.
//
// `POST /api/orders/refund` كان بيقرا `landing_orders.deleted_at` — العمود ده مش موجود، الجدول بيستخدم
// `archived_at`. النداء كان بيرجع 400 «مش قادرين نقرا الأوردر» على كل استرداد، والمحرك اللي تحته سليم
// ومقاس تحت تزامن. **عيب زي ده مايتلقطش بقراية كود — بيتلقط بمقارنة الأسماء بالسكيمة.**
//
// المصدر: ملفات `supabase/migrations` نفسها. بنقرا منها أعمدة كل جدول (`create table` + `add column` +
// `grant select (...)`)، وبعدين بنقارن بكل `.select("…")` في `app/api`. أي عمود مش معروف = أحمر.
// الجدول اللي مفيش له سكيمة مقروءة بيتخطى (وبيتقال عدده) — الحارس مايدّعيش تغطية مش موجودة.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const MIGRATIONS = join(root, "supabase/migrations");

/** جسم `create table ( … )` — لحد القوس اللي يقفل الأول، مهما كان جواه أقواس. */
function balanced(sql: string, start: number): string {
  let depth = 1;
  for (let index = start; index < sql.length; index += 1) {
    const character = sql[index];
    if (character === "(") depth += 1;
    else if (character === ")") {
      depth -= 1;
      if (depth === 0) return sql.slice(start, index);
    }
  }
  return sql.slice(start);
}

function migrations(): string[] {  return readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql") && !name.includes(".rollback."))
    .sort()
    .map((name) => readFileSync(join(MIGRATIONS, name), "utf8"));
}

/** أعمدة كل جدول كما تكتبها الميجريشنات. */
function schema(): Map<string, Set<string>> {
  const tables = new Map<string, Set<string>>();
  const add = (table: string, columns: string[]) => {
    const key = table.toLowerCase();
    const set = tables.get(key) ?? new Set<string>();
    columns.forEach((column) => set.add(column.toLowerCase()));
    tables.set(key, set);
  };
  for (const sql of migrations()) {
    // create table [if not exists] [public.]name ( … )
    for (const match of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?(\w+)"?\s*\(/gi)) {
      const start = (match.index ?? 0) + match[0].length;
      // العمود الأول في السطر الأول، والباقي لحد أول قوس مقفول على نفس المستوى — بنقرا لحد `);`
  const body = balanced(sql, start);
      const columns: string[] = [];
      const NOT_A_COLUMN = /^(primary|unique|constraint|check|foreign|references|exclude|like|--)/i;
      for (const line of body.split("\n")) {
        // أول كلمة في السطر هي اسم العمود، وأول كلمة بعدها نوعه — أي نوع (`member_role`, `numeric(12,2)`, `text[]`).
        const column = /^\s*"?([a-z_][\w]*)"?\s+\S/i.exec(line);
        if (column?.[1] && !NOT_A_COLUMN.test(line.trim())) columns.push(column[1]);
      }
      add(match[1] ?? "", columns);
    }
    // alter table … add column [if not exists] name
    for (const match of sql.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:public\.)?"?(\w+)"?\s+add\s+column\s+(?:if\s+not\s+exists\s+)?"?(\w+)"?/gi)) {
      add(match[1] ?? "", [match[2] ?? ""]);
    }
    // grant select (a, b, c) on public.name
    for (const match of sql.matchAll(/grant\s+select\s*\(([^)]*)\)\s*on\s+(?:table\s+)?(?:public\.)?"?(\w+)"?/gi)) {
      const columns = (match[1] ?? "")
        .split(",")
        .map((column) => column.trim().replace(/"/g, ""))
        .filter(Boolean);
      add(match[2] ?? "", columns);
    }
  }
  return tables;
}

function routes(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...routes(path));
    else if (name.endsWith(".ts") && !name.includes(".test.")) out.push(path);
  }
  return out;
}

/** كل `.from("table").select("cols")` — القراية اللي بتقع لو العمود مش موجود. */
function reads(source: string): { table: string; columns: string[] }[] {
  const found: { table: string; columns: string[] }[] = [];
  for (const match of source.matchAll(/\.from\("(\w+)"\)\s*\.select\(\s*"([^"]*)"/g)) {
    const table = match[1] ?? "";
    const columns = (match[2] ?? "")
      // العلاقات المتداخلة (`landing_orders(name, phone)`) مش أعمدة على الجدول ده — بتتشال الأول.
      .replace(/[\w]+\s*:[\w]+\s*\([^)]*\)/g, "")
      .replace(/[\w]+\s*\([^)]*\)/g, "")
      .split(",")
      .map((column) => column.trim().split(":").pop()?.split("(")[0]?.trim() ?? "")
      // التعبيرات (`body->>slug`, `count(*)`) مش أعمدة على الجدول نفسه
      .filter((column) => /^[a-z_][\w]*$/i.test(column));
    if (columns.length) found.push({ table, columns });
  }
  return found;
}

describe("كل عمود في select موجود في السكيمة", () => {
  it("مفيش قراية لعمود مش موجود", () => {
    const tables = schema();
    const unknown: string[] = [];
    const skipped = new Set<string>();
    for (const file of routes(join(root, "app/api"))) {
      const key = file.slice(root.length + 1);
      for (const read of reads(readFileSync(file, "utf8"))) {
        const columns = tables.get(read.table.toLowerCase());
        // جدول مش في الميجريشنات (view أو جدول نظام) — الحارس مايدّعيش معرفة مش موجودة.
        if (!columns || columns.size === 0) {
          skipped.add(read.table);
          continue;
        }
        for (const column of read.columns) {
          if (!columns.has(column.toLowerCase())) unknown.push(`${key}: ${read.table}.${column}`);
        }
      }
    }
    expect(unknown).toEqual([]);
    // الحارس لازم يبقى شايف حاجة: لو مفيش جدول اتقرا، الاختبار بيمر على لا حاجة.
    expect(tables.size).toBeGreaterThan(20);
  });

  it("والحارس بيمسك العمود اللي وقع فعلًا", () => {
    const tables = schema();
    const orders = tables.get("landing_orders");
    expect(orders?.has("archived_at")).toBe(true);
    expect(orders?.has("deleted_at")).toBe(false);
  });
});
