// سياسة `for all` بـ`using (is_workspace_member)` = المشاهد بيحذف.
//
// `delete` مابيسألش `with check` خالص — بيسأل `using` بس. فسياسة واحدة `for all` بتبان محترمة (الكتابة
// متقفولة بـ`with check (is_workspace_editor)`) وهي في الحقيقة بتمنح اللي بيقرا المتجر حق **الحذف**:
// `store_domains_member` (دومين المتجر) و`settings.set_all` (الشحن والتحصيل والعملة والضرائب).
//
// القاعدة: سياسة `for all` مسموحة بس لو `using` بتقفل على محرر/مالك. أي سياسة `for all` بـ`using` عضوية
// = أحمر. والقراءة للعضوية تتعمل في سياسة `for select` لوحدها — ده الشكل الصح مش استثناء.
//
// الاستثناءات مكتوبة هنا بسبابها، والقايمة بتقصر ومابتطولش: أي سياسة جديدة بتفشل من أول يوم.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const MIGRATIONS = join(root, "supabase/migrations");

/**
 * سياسات `for all` اللي `using` بتاعتها عضوية عادية، كما هي على آخر ميجريشن.
 *
 * **فاضية عن قصد.** القايمة دي مكانها تفضل فاضية؛ لو حاجة دخلت هنا يبقى فيه سبب مكتوب جنبها.
 */
const ALLOWED: Record<string, string> = {};

/** السياسات الحية: `create policy` بتضيف، و`drop policy` بتشيل. */
function live(): Map<string, { table: string; using: string }> {
  const policies = new Map<string, { table: string; using: string }>();
  const files = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql") && !name.includes(".rollback."))
    .sort();
  for (const name of files) {
    const sql = readFileSync(join(MIGRATIONS, name), "utf8");
    for (const statement of sql.split(";")) {
      const create = /create\s+policy\s+"?(\w+)"?\s+on\s+(?:public\.)?"?(\w+)"?\s+for\s+all\b([\s\S]*)/i.exec(statement);
      if (create?.[1] && create[2]) {
        const using = /using\s*\(([\s\S]*?)\)\s*(?:with\s+check|$)/i.exec(create[3] ?? "")?.[1] ?? "";
        policies.set(`${create[2]}.${create[1]}`, { table: create[2], using: using.replace(/\s+/g, " ").trim() });
      }
      for (const drop of statement.matchAll(/drop\s+policy\s+(?:if\s+exists\s+)?"?(\w+)"?\s+on\s+(?:public\.)?"?(\w+)"?/gi)) {
        policies.delete(`${drop[2]}.${drop[1]}`);
      }
    }
  }
  return policies;
}

describe("مفيش سياسة for all بتمنح المشاهد حذف", () => {
  it("كل for all بتقفل على محرر أو مالك", () => {
    const offenders = [...live().entries()]
      .filter(([key, policy]) => !ALLOWED[key] && /is_workspace_member\s*\(/.test(policy.using))
      .map(([key]) => key);
    expect(offenders).toEqual([]);
  });

  it("والحارس شايف السياسات فعلًا", () => {
    // حارس بيعدّي على لا حاجة أسوأ من حارس فاشل: لازم يلاقي سياسات `for all` في الميجريشنات.
    const all = [...live().values()].length;
    expect(all).toBeGreaterThan(5);
    // والتنتين اللي اتصلحوا في `0431` مابقوش `for all` خالص.
    const keys = [...live().keys()];
    expect(keys).not.toContain("store_domains.store_domains_member");
    expect(keys).not.toContain("settings.set_all");
  });
});
