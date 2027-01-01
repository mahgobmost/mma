// الباك-تيك جوه template literal في `catalog.ts` بيتكتب `\``، فأي أداة بتاخد النص **الخام** من الملف
// (زي ملفات المايغريشن) بتحط شرطة مائلة قبل الباك-تيك — والموديل بيقرا `\`messaging.voice_guardrails\``
// بدل اسم الحقل. الحارس اللي بيقارن ملف بملف بيعدّي، والقيمة اللي بتشتغل مختلفة.
//
// القاعدة: النص اللي بيتحط في القاعدة هو **النص المقيَّم**، ومفيش شرطة مائلة قبل أي باك-تيك.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_CATALOG } from "./catalog";

const dir = join(process.cwd(), "supabase/migrations");

/**
 * التعليمة اللي بقت في القاعدة من مايغريشن حديثة (٠٢٩٠ وطالع). المايغريشنات الأقدم سابقة للكتالوج الحالي
 * بمراجعات، ومقارنتها بالكتالوج هتطلع فروق تاريخية مش عيوب — اللي بيهمنا إن أي تعليمة بنبعتها النهارده
 * توصل زي ما الكود بيقراها.
 */
function latestPrompts(): Map<string, { file: string; text: string }> {
  const out = new Map<string, { file: string; text: string }>();
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith(".sql") || name.includes(".rollback.")) continue;
    if (name < "0290") continue;
    const sql = readFileSync(join(dir, name), "utf8");
    // كل بلوك `$p$…$p$` بيتنسب للوكيل اللي اسمه في أقرب `d.key = '…'` قبله — الملف الواحد بيكتب أكتر من وكيل.
    for (const block of sql.matchAll(/\$p\$([\s\S]*?)\$p\$/g)) {
      const before = sql.slice(Math.max(0, (block.index ?? 0) - 500), block.index ?? 0);
      const keys = [...before.matchAll(/d\.key = '([a-z_0-9]+)'/g)].map((m) => String(m[1] ?? ""));
      const key = keys[keys.length - 1] ?? "";
      if (!key) continue;
      const text = block[1] ?? "";
      if (text.trim()) out.set(key, { file: name, text });
    }
  }
  return out;
}

describe("النص اللي الموديل بيقراه", () => {
  it("مفيش شرطة مائلة قبل باك-تيك في أي تعليمة مكتوبة في مايغريشن", () => {
    const dirty: string[] = [];
    for (const [key, entry] of latestPrompts()) {
      if (entry.text.includes("\\`")) dirty.push(`${key} في ${entry.file}`);
    }
    expect(dirty, `نص فيه باك-تيك مهروب:\n${dirty.join("\n")}`).toEqual([]);
  });

  it("والتعليمة اللي في القاعدة هي نفس النص المقيَّم اللي في الكتالوج", () => {
    const mismatched: string[] = [];
    for (const [key, entry] of latestPrompts()) {
      const evaluated = AGENT_CATALOG.find((agent) => agent.key === key)?.sourceText ?? "";
      if (evaluated && evaluated !== entry.text) mismatched.push(`${key} (${entry.file})`);
    }
    expect(mismatched, `التعليمة في الملف مش زي اللي الكود بيقراه:\n${mismatched.join("\n")}`).toEqual([]);
  });
});
