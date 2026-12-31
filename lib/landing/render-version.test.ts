// The stamp is what makes «أعد نشر» appear, and nothing was raising it.
//
// A published page keeps its own finished HTML: a fix to the template never reaches a page published
// before it. `RENDER_VERSION` is the memory of which build wrote a page, and the pages screen turns it
// into the republish button. The version had not moved since it was introduced, so every page was
// stamped with it, the list found nothing stale, and the button was never drawn — the template had
// changed (the currency pixel, and the currency line that was flipping the numbers) with no way to push
// it out. These tests fail the day the constant is bumped without a page to prove it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RENDER_VERSION, isStaleRender } from "./render-version";

const source = readFileSync(join(process.cwd(), "app/pages/page.tsx"), "utf8");
const version = readFileSync(join(process.cwd(), "lib/landing/render-version.ts"), "utf8");

describe("ختم بناء الصفحة", () => {
  it("صفحة مختومة بالنسخة اللي قبل الرفع بقت قديمة", () => {
    expect(isStaleRender({ render_version: "2026-12-31.1" })).toBe(true);
  });

  it("صفحة مختومة بالنسخة الحالية مش قديمة", () => {
    expect(isStaleRender({ render_version: RENDER_VERSION })).toBe(false);
  });

  it("صفحة من غير ختم قديمة، مش حديثة", () => {
    expect(isStaleRender({})).toBe(true);
    expect(isStaleRender(null)).toBe(true);
    expect(isStaleRender({ render_version: 3 })).toBe(true);
  });

  it("النسخة اترفعت عن اللي كانت، والسبب مكتوب جنبها", () => {
    expect(RENDER_VERSION).not.toBe("2026-12-31.1");
    expect(RENDER_VERSION).toBe("2026-12-31.3");
    // The reason travels with the number: the next person has to know what they are reprinting.
    expect(version).toContain("landing-pixel-currency");
    expect(version).toContain("currency");
    // And the reason for this bump: the struck price and its badge stopped printing on their own, so a
    // page already out has to come back through «أعد نشر».
    expect(version).toContain("struck price");
  });

  it("شاشة الصفحات بتحسب القديم بالختم في الزرار الجماعي والفردي", () => {
    // The bulk button counts `stale`, which asks `isStaleRender`.
    expect(source).toContain("isStaleRender(row.body)");
    expect(source).toContain("stale.length ? (");
    // The per-row button reads `current`, and `current` has to be the same rule — otherwise a page with
    // the old form marker keeps its «الفورم الجديد» badge and no way to republish it.
    expect(source).toContain("const current = html.includes(CURRENT_FORM) && !isStaleRender(row.body);");
    expect(source).toContain("{!current && !draft ? (");
  });
});
