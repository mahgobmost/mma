// الحارس: زرار في شاشة الثيمات مايفتحش تاب فاضي.
//
// اتقاس على الحي: «عدّل الثيم» فتح تاب `about:blank` في ٣ محاولات من ٥. تاب من `window.open` أو من
// `target="_blank"` بيتبلوك أو بيفتح فاضي، والمستخدم بيشوف «الصفحة اتشالت». الروابط اللي بتوصل للمتجر
// من `/themes` بقت تتنقّل في نفس التاب — مفيش تاب يتولد فاضي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/themes/page.tsx"), "utf8");

describe("شاشة الثيمات بتوصل للمتجر", () => {
  it("مفيش target=_blank ولا window.open في الكود", () => {
    // التعليقات بتتكلم عن `window.open` وعن سبب رفضه، فهي مش استعمال.
    const code = page.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(code).not.toContain('target="_blank"');
    expect(code).not.toContain("window.open");
  });

  it("اللينك لسه لينك حقيقي للمتجر", () => {
    expect(page).toContain("data-open-store");
    expect(page).toMatch(/href=\{`\/s\/\$\{slug\}`\}/);
    expect(page).toContain("rel=\"noopener\"");
  });
});
