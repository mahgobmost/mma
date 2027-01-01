// «تم إعداد ثلاثة خيارات للتموضع…» — إعلان عن الشغل بدل الشغل. البوابة رفضته صح، والتصحيح تعليمة
// بتقول الشكل المطلوب، مش تخفيف للحارس.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { AGENT_CATALOG } from "./catalog";

// النص **المقيَّم** اللي الموديل بيقراه، مش نص الملف الخام: الباك-تيك المهروب في الملف بيوصل للقاعدة بشرطة
// مائلة، والحارس اللي بيقارن ملف بملف بيعدّي والقيمة اللي بتشتغل مختلفة.
const catalog = AGENT_CATALOG.find((agent) => agent.key === "agent_10")?.sourceText ?? "";
const migration = readFileSync(join(process.cwd(), "supabase/migrations/0290_agent_10_writes_the_three_paths.sql"), "utf8");
const guard = readFileSync(join(process.cwd(), "lib/runs/artifact.ts"), "utf8");

function promptOf(source: string): string {
  if (source.includes("$p$")) {
    const start = source.indexOf("$p$") + 3;
    return source.slice(start, source.indexOf("$p$", start));
  }
  return source;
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

  // بايت ببايت، مش نص بعد `trim`: تعليمة الوكيل اللي القاعدة بتقراها واللي الحارس بيقارنها لازم يكونوا نفس
  // الحاجة بالظبط. `trim` كان بيمسح نيوالين زيادة في الآخر، فالحارس بيعدّي والفرق الحقيقي مخفي.
  it("والمايغريشن بتحمل نفس بايتات الكتالوج", () => {
    const fromCatalog = Buffer.from(promptOf(catalog), "utf8");
    const fromMigration = Buffer.from(promptOf(migration), "utf8");
    expect(fromMigration.length).toBe(fromCatalog.length);
    const md5 = (b: Buffer) => createHash("md5").update(b).digest("hex");
    expect(md5(fromMigration)).toBe(md5(fromCatalog));
  });

  it("والمايغريشن بترجع النسخة القديمة في الـrollback بدل ما تمسحها", () => {
    const rollback = readFileSync(join(process.cwd(), "supabase/migrations/0290_agent_10_writes_the_three_paths.rollback.sql"), "utf8");
    expect(rollback).toContain("is_active = true");
    expect(rollback).not.toContain("delete from");
  });
});
