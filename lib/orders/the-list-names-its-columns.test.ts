// قايمة الأوردرات بتقرا من `orders_page`، والدالة `security invoker` — يعني بتقرا بصلاحية المستخدم.
// و`select o.*` جوه الدالة بيفتح كل عمود في `landing_orders`، فأول ما عمود يتسحب عن `authenticated`
// القايمة كلها تقع بـ403 على عمود مش بتستخدمه. اللي تحت بيقفل الباب ده من الاتجاهين: مفيش نجمة في
// الدالة، ومفيش نجمة في الكود.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const migrationsDir = "supabase/migrations";

/** الأسطر اللي بتتنفّذ فعلًا: التعليق مش قراية. */
function codeLines(sql: string): string[] {
  return sql
    .split("\n")
    .map((line) => line.replace(/--.*$/, ""))
    .filter((line) => line.trim().length > 0);
}

function migrations(): string[] {
  return readdirSync(join(root, migrationsDir))
    .filter((name) => /^\d+_.*\.sql$/.test(name) && !name.includes(".rollback."))
    .sort((a, b) => Number(a.split("_")[0]) - Number(b.split("_")[0]));
}

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(tsx?)$/.test(name)) out.push(path);
  }
  return out;
}

describe("قايمة الأوردرات بتسمّي أعمدتها", () => {
  const creating = migrations().filter((name) =>
    /create or replace function orders_page/i.test(readFileSync(join(root, migrationsDir, name), "utf8")),
  );

  function latest(): string {
    const name = creating[creating.length - 1];
    if (!name) throw new Error("مفيش ميجريشن بتعرّف orders_page");
    return name;
  }

  it("آخر تعريف لـorders_page مافيهوش نجمة على landing_orders", () => {
    expect(creating.length).toBeGreaterThan(0);
    const latestFile = latest();
    const stars = codeLines(readFileSync(join(root, migrationsDir, latestFile), "utf8")).filter((line) =>
      /select\s+o\.\*|select\s+\*\s+from\s+landing_orders/i.test(line),
    );
    expect({ latest: latestFile, stars }).toEqual({ latest: latestFile, stars: [] });
  });

  it("الأعمدة اللي الشاشة والشيت بيقروا بيها كلها مسمّاة", () => {
    const sql = readFileSync(join(root, migrationsDir, latest()), "utf8");
    for (const column of [
      "id",
      "workspace_id",
      "order_no",
      "name",
      "phone",
      "governorate",
      "address",
      "bundle",
      "status",
      "payment_status",
      "total",
      "created_at",
      "viewed_at",
      "source",
      "spam_at",
    ]) {
      expect({ column, named: new RegExp(`\\bo\\.${column}\\b`).test(sql) }).toEqual({ column, named: true });
    }
  });

  it("مفيش قراية نجمة لـlanding_orders في الكود", () => {
    const files = [...sources("app"), ...sources("lib"), ...sources("components")];
    const offenders = files.filter((file) => {
      const text = readFileSync(join(root, file), "utf8");
      return (
        /from\("landing_orders"\)\s*\n?\s*\.select\(\s*\)/.test(text) ||
        /from\("landing_orders"\)\s*\n?\s*\.select\(\s*"\*"/.test(text)
      );
    });
    expect(offenders).toEqual([]);
  });

  it("العمود المسحوب ip مش في أي تعريف جديد للدالة", () => {
    const sql = readFileSync(join(root, migrationsDir, latest()), "utf8");
    const named = codeLines(sql).filter((line) => /\bo\.ip\b|\bo\.ip_country\b/.test(line));
    expect(named).toEqual([]);
  });
});
