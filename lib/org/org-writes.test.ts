// The three writes on the organisation screen, and the worst of them is the key.
//
// All three read only `error`, and a refused write answers with no rows and no error:
//   · the settings upsert left the model and the budget on the old numbers while saying «اتحفظت»;
//   · the API key insert printed a key on the screen that opens nothing, and the person copies it into a
//     service before finding out;
//   · revoking a key said «اتلغى» over a key that still works — worse than never having created it,
//     because the person who leaked it believes it is dead.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/org/page.tsx"), "utf8");

describe("شاشة المنظمة", () => {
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

  it("المفتاح مايتعرضش قبل ما الصف يتأكد", () => {
    const refusedAt = source.indexOf("المفتاح ماتسجلش");
    const shownAt = source.indexOf("setFreshKey(key)");
    expect(refusedAt).toBeGreaterThan(-1);
    // The refusal comes before the key is put on the screen.
    expect(shownAt).toBeGreaterThan(refusedAt);
  });

  it("الإلغاء اللي ماحصلش بيقول إن المفتاح لسه شغال", () => {
    expect(source).toContain("والمفتاح لسه شغال");
  });

  it("الإعدادات بتقول لما ميتحفظوش", () => {
    expect(source).toContain("الإعدادات ماتحفظتش");
  });
});
