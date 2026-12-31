// The editor creates a page and points at its id.
//
// The id was generated here so the editor had something to open at once, and the insert was never read
// back — a refused insert answers with no rows and no error, so the editor opened an id that was never
// written: a page that saves nowhere.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/landing/source/route.ts"), "utf8");

describe("صفحة المحرر", () => {
  it("الإدخال بيتقرا بعد الكتابة", () => {
    expect(source).toMatch(/body: options \? \{ facts, slots, options \} : \{ facts, slots \},\s*\}\)\.select\("id"\)/);
  });

  it("صفر صفوف مش صفحة اتعملت", () => {
    expect(source).toContain("insert_refused");
    expect(source).toContain("مفيش صف رجع من القاعدة");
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
