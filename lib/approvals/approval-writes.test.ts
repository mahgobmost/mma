// A decision is the only thing that moves a paused run.
//
// Both writes behind the approve/reject button read only `error`, and a refused update answers with no
// rows and no error: the screen said «اتعمد الطلب» over a run still stopped at the gate.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/approvals/page.tsx"), "utf8");

describe("قرار الطلب", () => {
  it("كل كتابة في الشاشة بتقرا اللي رجع", () => {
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

  it("التشغيل اللي مارضيش يكمل بيقول إنه مارضيش", () => {
    expect(source).toContain("التشغيل مارضيش يكمل");
  });

  it("المرحلة اللي ماتغيّرتش بتقول إنها ماتغيّرتش", () => {
    expect(source).toContain("المرحلة ماتغيّرتش");
  });
});
