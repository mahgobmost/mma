// A page counted as republished while it still serves the old HTML.
//
// Both writes in the republish loop read only `error`, and a refused update answers with no rows and no
// error. The page was pushed into `updated` either way, so the report said thirty pages were republished
// when some of them were still the version this route exists to replace.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/landing/republish/route.ts"), "utf8");

describe("إعادة النشر", () => {
  it("الكتابة بتقرا اللي رجع، والصفحة اللي ماتكتبتش بتتحسب متخطّية", () => {
    expect(source.match(/\.select\("id,body"\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(source).toContain('reason: "write_refused"');
  });

  it("الصفحة ماتتحسبش متحدّثة غير لما الصف الراجع يطابق اللي بنيناه", () => {
    // A row coming back proves the write was accepted, not that the page changed: the live check found a
    // page counted as republished whose stored HTML and render_version were both still the old ones.
    expect(source).toContain("republishVerdict(");
    expect(source.match(/write_unverified:/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    const verdictAt = source.indexOf("const verdict = republishVerdict(");
    const pushAt = source.indexOf("updated.push(row.id)", verdictAt);
    expect(verdictAt).toBeGreaterThan(-1);
    expect(pushAt).toBeGreaterThan(verdictAt);
  });

  it("الصفحة ماتتحسبش متحدّثة غير لما الصف يرجع", () => {
    const refusedAt = source.indexOf('reason: "write_refused"');
    const updatedAt = source.indexOf("updated.push(row.id)", refusedAt);
    expect(refusedAt).toBeGreaterThan(-1);
    expect(updatedAt).toBeGreaterThan(refusedAt);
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
