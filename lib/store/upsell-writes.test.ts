// Linked products are a delete and an insert, and both were fired without reading the answer.
//
// A refused write answers with no rows and no error. A delete that matched nothing leaves the link on the
// storefront while the screen says the links were saved; an insert that matched nothing leaves a link the
// merchant believes she made.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "components/product-upsells.tsx"), "utf8");

describe("المنتجات المرتبطة", () => {
  it("الشيل بيتأكد بعدد الصفوف اللي رجعت", () => {
    expect(source).toMatch(/\.delete\(\)\.in\("id", drop\.map\(\(row\) => row\.id\)\)\.select\("id"\)/);
    expect(source).toContain("ماتشالتش كلها");
  });

  it("الإضافة بتتأكد بعدد الصفوف اللي رجعت", () => {
    expect(source).toMatch(/\.insert\(wanted\)\.select\("id"\)/);
    expect(source).toContain("ماتربطتش");
  });

  it("مفيش كتابة في المكوّن بلا تأكيد", () => {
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
