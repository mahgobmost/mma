// The chat id is the address the alerts go to.
//
// The upsert read only `error`, and a refused write answers with no rows and no error: the screen said the
// chat id was saved while the channel kept pointing at nothing.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "components/telegram-channel.tsx"), "utf8");

describe("قناة تليجرام", () => {
  it("الـupsert بيتقرا بعد الكتابة", () => {
    expect(source).toMatch(/\{ onConflict: "workspace_id" \}\)\s*\.select\("workspace_id"\)/);
    expect(source).toContain("الـchat id ماتحفظش");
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
