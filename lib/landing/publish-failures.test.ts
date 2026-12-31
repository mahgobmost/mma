// Every way publishing can fail says why.
//
// The route answered `source_incomplete` with a bare 400 and no message. The screen prints its own
// fallback («النشر ماحصلش.»), so the merchant was told that nothing happened and never what was missing
// — a store row (which is shown at /s/<slug> and needs no HTML published) looked like a broken button.
//
// This test reads the route and fails when a refusal carries a code and no sentence. It is deliberately
// textual: the point is the shape of every answer, including the ones nobody wrote a unit test for.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/api/landing/publish/route.ts"), "utf8");

/**
 * Every refusal, found by its `code:` — a code only ever appears in a `ok: false` answer here. The window
 * after it is the rest of that answer, long enough for a message written on the following lines.
 */
function refusals(text: string): Array<{ code: string; body: string }> {
  const found: Array<{ code: string; body: string }> = [];
  for (const match of text.matchAll(/code: "([a-z_]+)"/g)) {
    const at = match.index ?? 0;
    found.push({ code: match[1]!, body: text.slice(at, at + 700) });
  }
  return found;
}

describe("ردود فشل النشر", () => {
  it("كل رفض فيه كود وفيه جملة عربية تقول السبب", () => {
    const found = refusals(source);
    expect(found.length).toBeGreaterThanOrEqual(8);
    const silent = found.filter((item) => !/\bmessage:/.test(item.body)).map((item) => item.code);
    expect(silent).toEqual([]);
  });

  it("الرسالة مش مجرد رسالة قاعدة بيانات", () => {
    // `message: read.error?.message` alone leaves the merchant with an English database sentence or
    // nothing at all when there is no error object.
    const bare = refusals(source).filter((item) => /message:\s*[\w.]*error\??\.message\s*[,}]/.test(item.body)).map((item) => item.code);
    expect(bare).toEqual([]);
  });
});
