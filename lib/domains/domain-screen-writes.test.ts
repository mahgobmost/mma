// Every write on the domains screen has to say whether it happened.
//
// Supabase answers a write that a row-level policy refused with no rows and no error. The two writes on
// this screen — the verdict of a verification check, and the removal of a domain — were both read only
// for `error`, so «الدومين اتشال» was printed over a row that never moved and «متحقق» over a status that
// was never written. `.select()` after the write is what turns that silence into a value the screen can
// test, and this reads the screen itself so the next write added to it cannot forget.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/domains/page.tsx"), "utf8");

/** Every write call in the file, with the text of its whole statement. */
function writes(text: string): Array<{ kind: string; statement: string; line: number }> {
  const lines = text.split("\n");
  const found: Array<{ kind: string; statement: string; line: number }> = [];
  lines.forEach((line, index) => {
    const call = line.match(/\.(insert|update|upsert|delete)\s*\(/);
    if (!call) return;
    const parts: string[] = [];
    for (let at = index; at < lines.length && at < index + 40; at += 1) {
      const current = lines[at] ?? "";
      parts.push(current);
      if (/;\s*$/.test(current)) break;
    }
    found.push({ kind: call[1] ?? "", statement: parts.join("\n"), line: index + 1 });
  });
  return found;
}

describe("شاشة الدومين", () => {
  it("كل كتابة بتسأل القاعدة: فيه صف رجع؟", () => {
    const silent = writes(source)
      .filter((write) => !/\.select\s*\(/.test(write.statement))
      .map((write) => `${write.line}: ${write.kind}`);
    expect(silent).toEqual([]);
  });

  it("الفحص اللي مكتابش بيقول إنه مكتابش", () => {
    expect(source).toContain("حالته ماتكتبتش على الدومين");
  });

  it("الحذف اللي مالاقاش صف مش بيقول «اتشال»", () => {
    const removeAt = source.indexOf("const remove = async");
    const block = source.slice(removeAt, removeAt + 1200);
    expect(block).toContain('.select("id")');
    expect(block).toContain("ماتشالش");
  });

  it("اللينك بيترفض بدل ما يتحوّل لدومين تاني في السر", () => {
    // The rule lives in `checkDomain`, and the screen may only store what it approved.
    expect(source).toContain("checkDomain(draft)");
    expect(source).toContain("const domain = check.domain;");
  });
});
