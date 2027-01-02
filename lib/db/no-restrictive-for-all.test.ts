// سياسة restrictive بـ`for all` بتقفل القراية كمان — مش بتضيّق الكتابة بس.
//
// **العيب المقيس (٢ يناير):** `0424` كتبت `as restrictive for all` على `plugins`. `for all` بتغطي
// `select`، والسياسة المقيدة بتتجمع **AND** مع كل سياسة permissive — فالـviewer اللي المفروض يقرا
// (15 صف) بقى يقرا **صفر**. الحارس ده بيمنع التكرار: أي سياسة restrictive `for all` على جدول ليه
// قراية منفصلة = فشل، لأن الشكل الصح تلات سياسات (`insert`/`update`/`delete`) والقراية ماتتلمسش.
//
// الدرس: **افحص `pg_policies` الحية قبل أي سياسة**، مش الميجريشن القديم — `0375` و`0424` كانوا نفس الغلطة.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = "supabase/migrations";
const files = readdirSync(DIR).filter((name) => name.endsWith(".sql") && !name.includes("rollback"));

/** كل سياسة في ملف: نص `create policy` لحد الفاصلة المنقوطة. */
function policies(sql: string): string[] {
  return (sql.match(/create policy[\s\S]*?;/gi) ?? []).map((statement) => statement.replace(/\s+/g, " "));
}

describe("مفيش سياسة restrictive بـ`for all`", () => {
  it("كل سياسة مقيدة بتسمّي الفعل اللي بتضيّقه", () => {
    const bad: string[] = [];
    for (const file of files) {
      for (const statement of policies(readFileSync(`${DIR}/${file}`, "utf8"))) {
        if (!/as restrictive/i.test(statement)) continue;
        // `for all` في سياسة مقيدة = قراية مقفولة كمان، وده مش اللي بيتكتب عشانه.
        if (/\bfor all\b/i.test(statement)) bad.push(`${file}: ${statement.slice(0, 110)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("والسياسة المقيدة بتقول الكتابة بس (insert/update/delete)", () => {
    const restrictive = files
      .flatMap((file) => policies(readFileSync(`${DIR}/${file}`, "utf8")).map((statement) => ({ file, statement })))
      .filter(({ statement }) => /as restrictive/i.test(statement));
    // لو الحارس ده بقى صفر، يبقى الشرط اللي فوق بيمر على لا شيء — وده أسوأ من الفشل.
    expect(restrictive.length).toBeGreaterThan(0);
    for (const { file, statement } of restrictive) {
      expect(statement, file).toMatch(/\bfor (insert|update|delete)\b/i);
    }
  });
});

describe("السجلات ماتتمسحش من عميل", () => {
  const sql = readFileSync("supabase/migrations/0426_records_are_not_deletable.sql", "utf8");

  it("سجل الاستهلاك append-only: مفيش delete لأي دور عميل", () => {
    // سجل فلوس: مسحه = إنكار استهلاك. `using (false)` مع restrictive = مفيش مسح لأي دور `authenticated`،
    // والـ`service_role` (بيتخطى RLS) لسه بيقدر ينضّف من وظيفة خدمة.
    expect(sql).toMatch(/organization_usage_no_delete[\s\S]*?as restrictive[\s\S]*?for delete[\s\S]*?using \(false\)/);
    // والقراية/التحديث مااتلمسوش: العدّاد لسه بيتحدّث.
    expect(sql).not.toMatch(/organization_usage[\s\S]*?for select/i);
    expect(sql).not.toMatch(/organization_usage[\s\S]*?for update/i);
  });

  it("بيانات التتبّع تتمسح لصاحب المساحة بس", () => {
    for (const table of ["order_contacts", "order_ips"]) {
      expect(sql).toMatch(new RegExp(`${table}_delete_owner[\\s\\S]*?for delete[\\s\\S]*?m\\.role = 'owner'`));
    }
  });

  it("والملف ليه rollback", () => {
    expect(readFileSync("supabase/migrations/0426_records_are_not_deletable.rollback.sql", "utf8")).toContain("drop policy");
  });
});
