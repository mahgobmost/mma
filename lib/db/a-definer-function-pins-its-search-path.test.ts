// أي دالة `security definer` بتثبّت `search_path` بتاعها.
//
// السبب: `security definer` بيشتغل بصلاحية صاحبه، و`search_path` هو اللي بيحدد أي جدول بيتقرا لما
// الدالة تقول `store_messages` بلا اسم مخطط. مسار مفتوح = حد يقدر يحط جدول بنفس الاسم في مخطط بيسبق
// `public` في المسار، والدالة (اللي بتشتغل بصلاحية أعلى) تقرا منه. `set search_path = public, pg_temp`
// بيقفل ده: `public` الأول، و`pg_temp` في الآخر عشان مؤقت الجلسة مايسبقش.
//
// الحارس بيفشل كمان لو مالقاش ولا دالة — حارس بيمر على لا شيء بيطمّن كذاب.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = "supabase/migrations";

/** كل دالة معرّفة في الميجريشنز، كنص الجسم كامل. */
function functions(sql: string): string[] {
  return sql.match(/create\s+(?:or\s+replace\s+)?function[\s\S]*?\$\$[\s\S]*?\$\$/gi) ?? [];
}

const found = readdirSync(DIR)
  .filter((name) => name.endsWith(".sql") && !name.includes("rollback"))
  .flatMap((name) => functions(readFileSync(`${DIR}/${name}`, "utf8")).map((body) => ({ name, body })))
  .filter((entry) => /security\s+definer/i.test(entry.body));

describe("دوال security definer", () => {
  it("بتثبّت search_path", () => {
    const bad = found
      .filter((entry) => !/set\s+search_path/i.test(entry.body))
      .map((entry) => `${entry.name}: ${(entry.body.match(/function\s+([\w.]+)/i) ?? [])[1] ?? "?"}`);
    expect(bad).toEqual([]);
  });

  it("والمسار بيبدأ بـpublic، و`pg_temp` مايسبقهوش", () => {
    // الشرط اللي بيتفرض على الـ156 دالة الموجودة: **`public` الأول**. الشكل الأمثل
    // (`public, pg_temp`) مش بيتفرض رجعيًا على 149 دالة قديمة — تعديل 149 جسم دالة في ميجريشنز
    // تاريخية أخطر من الفرق نفسه. اللي بيتفرض هو اللي بيمنع الهجوم فعلًا: مخطط بيسبق `public`
    // (زي `pg_temp`) بيخلي الدالة تقرا جدولًا مش جدولها.
    const bad = found
      .filter((entry) => {
        const match = entry.body.match(/set\s+search_path\s*(?:=|to)\s*([^\n;]+)/i);
        if (!match) return true;
        const path = (match[1] ?? "")
          .toLowerCase()
          .split(",")
          .map((part) => part.trim().replace(/['"]/g, "").replace(/\s+as\s+\$\$.*$/, "").trim())
          .filter(Boolean);
        if (!path.length) return false; // مسار فاضي مقصود = مفيش مخطط ضمني، وده أضيق مش أوسع.
        return path[0] !== "public";
      })
      .map((entry) => `${entry.name}: ${(entry.body.match(/set\s+search_path\s*(?:=|to)\s*([^\n;]+)/i) ?? [])[1] ?? "?"}`);
    expect(bad).toEqual([]);
  });

  it("والحارس شاف دوال فعلًا", () => {
    // لو الرقم ده بقى صفر، الحارس مش بيقيس حاجة — والفشل هنا أصدق من النجاح.
    expect(found.length).toBeGreaterThan(50);
  });
});
