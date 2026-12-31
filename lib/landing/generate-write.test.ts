// A generated page that was never stored.
//
// The insert read only `error`, and a refused insert answers with no rows and no error: the answer carried
// a page the merchant could open from the response and never find in «الصفحات».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/landing/generate/route.ts"), "utf8");

describe("توليد الصفحة", () => {
  it("الصفحة اللي اتخزنت بتتأكد", () => {
    expect(source).toContain("store_refused");
    expect(source).toContain("مفيش صف رجع من القاعدة. يا إما مش من حقك تضيف صفحة");
  });

  it("الكاش كمان بيتأكد — بس من غير ما يفشّل الصفحة", () => {
    expect(source).toContain("ماتخزنتش في الكاش");
    expect(source).toMatch(/stored\.error \|\| !\(\(stored\.data \?\? \[\]\) as unknown\[\]\)\.length\)/);
  });

  it("مفيش كتابة في الراوت بلا تأكيد", () => {
    const lines = source.split("\n");
    const silent: string[] = [];
    lines.forEach((line, index) => {
      const call = line.match(/\.(insert|update|upsert|delete)\s*\(/);
      if (!call) return;
      const parts: string[] = [];
      for (let at = index; at < lines.length && at < index + 60; at += 1) {
        const current = lines[at] ?? "";
        parts.push(current);
        if (/;\s*$/.test(current)) break;
      }
      const statement = parts.join("\n");
      if (!statement.includes(".from(")) return;
      if (!/\.select\s*\(/.test(statement)) silent.push(`${index + 1}: ${call[1]}`);
    });
    expect(silent).toEqual([]);
  });
});
