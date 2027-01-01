// «تم إعداد ثلاثة خيارات للتموضع…» — إعلان عن الشغل بدل الشغل. البوابة رفضته صح، والتصحيح تعليمة
// بتقول الشكل المطلوب، مش تخفيف للحارس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const catalog = readFileSync(join(process.cwd(), "lib/agents/catalog.ts"), "utf8");
const migration = readFileSync(join(process.cwd(), "supabase/migrations/0290_agent_10_writes_the_three_paths.sql"), "utf8");
const guard = readFileSync(join(process.cwd(), "lib/runs/artifact.ts"), "utf8");

function promptOf(source: string): string {
  if (source.includes("$p$")) {
    const start = source.indexOf("$p$") + 3;
    return source.slice(start, source.indexOf("$p$", start));
  }
  const key = source.indexOf('key: "agent_10"');
  const start = source.indexOf("sourceText: `", key) + "sourceText: `".length;
  return source.slice(start, source.indexOf("`,\n  },", start));
}

describe("وكيل التموضع بيكتب الجملة نفسها", () => {
  it("التعليمة بتمنع الإعلان وبتطلب الجملة والمقايضة", () => {
    const text = promptOf(catalog);
    expect(text).toContain("تم إعداد");
    expect(text).toContain("بنتنازل عن");
    // التلات مسارات بأسمائهم: الشكل اللي البوابة بتطلبه، مش نجاح مفروض.
    for (const name of ["محافظ", "متوازن", "هجومي"]) expect(text).toContain(name);
    expect(text).toContain("المقايضة");
  });

  it("ومافيش كلمة بتطلب «النجاح» أو تعديل الحارس", () => {
    const text = promptOf(catalog);
    for (const bad of ["عدّي البوابة", "متترفضش", "announces_instead_of_delivers"]) {
      expect(text).not.toContain(bad);
    }
    // الحارس زي ما هو: القاعدة اللي بترفض الإعلان لسه في `artifact.ts` بنفس الكلمة.
    expect(guard).toContain("announces_instead_of_delivers");
  });

  it("والمايغريشن بتحمل نفس النص اللي في الكتالوج بالحرف", () => {
    const fromCatalog = promptOf(catalog).trim();
    const fromMigration = promptOf(migration).trim();
    expect(fromMigration).toBe(fromCatalog);
  });

  it("والمايغريشن بترجع النسخة القديمة في الـrollback بدل ما تمسحها", () => {
    const rollback = readFileSync(join(process.cwd(), "supabase/migrations/0290_agent_10_writes_the_three_paths.rollback.sql"), "utf8");
    expect(rollback).toContain("is_active = true");
    expect(rollback).not.toContain("delete from");
  });
});
