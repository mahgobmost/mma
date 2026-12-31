// The playbook and the goal are what every stage reads.
//
// Both inserts read only `error`, and a refused insert answers with no rows and no error: «كل المراحل
// الجاية هتقراه» was printed over a playbook that was never written, and the run then followed a rule
// nobody set.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/company/page.tsx"), "utf8");

describe("الشركة", () => {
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

  it("البلايبوك والهدف بيقولوا لما ميتحفظوش", () => {
    expect(source).toContain("البلايبوك ماتحفظش");
    expect(source).toContain("الهدف ماتحفظش");
  });
});
