// A segment that did not save is a list of customers the merchant thinks she picked.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/segments/page.tsx"), "utf8");

describe("شرائح العملاء", () => {
  it("كل كتابة بتقرا اللي رجع", () => {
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

  it("التعديل والإضافة والحذف كلهم بيقولوا لما ميحصلوش", () => {
    expect(source).toContain("الشريحة ماتعدّلتش");
    expect(source).toContain("الشريحة ماتحفظتش");
    expect(source).toContain("الشريحة ماتشالتش");
  });
});
