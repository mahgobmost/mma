// A post that was not written is a post the shop is not publishing.
//
// Publishing, unpublishing, deleting and the editor's own save all read only `error`. A refused write
// answers with no rows and no error, so «المقال اتنشر» was printed over an article the storefront still
// showed as a draft, and a delete that matched nothing still said the article was gone.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/blog/page.tsx"), "utf8");

describe("مقالات المتجر", () => {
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

  it("الحالة والمقال والحذف كلهم بيقولوا لما ميحصلوش", () => {
    expect(source).toContain("حالة المقال ماتغيّرتش");
    expect(source).toContain("المقال ماتشالش");
    expect(source).toContain("المقال ماتضافش");
    expect(source).toContain("التعديل ماتحفظش");
  });
});
