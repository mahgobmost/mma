// A published page that was never written is the worst kind of «اتنشرت».
//
// Completing a draft is one update, and it read only `error`. A refused update answers with no rows and no
// error, so the answer said `completed_draft: true` while the page stayed a draft in the pages screen —
// and the merchant shared a link to a page that is not the one she made.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/landing/publish/route.ts"), "utf8");

describe("نشر الصفحة", () => {
  it("إكمال المسودة بيتقرا بعد الكتابة", () => {
    // The draft-completion update ends with `.eq("id", row.id)` then `.select("id")`, with the reason it
    // exists written between them.
    const at = source.indexOf('campaign_promise: slots.headline,\n      })');
    expect(at).toBeGreaterThan(-1);
    const statement = source.slice(at, at + 500);
    expect(statement).toContain('.eq("id", row.id)');
    expect(statement).toContain('.select("id")');
  });

  it("صفر صفوف مش «اتنشرت»", () => {
    expect(source).toContain("مفيش حاجة اتغيّرت");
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
