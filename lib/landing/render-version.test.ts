// The stamp is what makes «أعد نشر» appear, and nothing was raising it.
//
// A published page keeps its own finished HTML: a fix to the template never reaches a page published
// before it. `RENDER_VERSION` is the memory of which build wrote a page, and the pages screen turns it
// into the republish button. The version had not moved since it was introduced, so every page was
// stamped with it, the list found nothing stale, and the button was never drawn — the template had
// changed (the currency pixel, and the currency line that was flipping the numbers) with no way to push
// it out. These tests fail the day the constant is bumped without a page to prove it.
import { readFileSync } from "node:fs";
import { rowActions } from "../store/pages-row-actions";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RENDER_VERSION, isStaleRender } from "./render-version";

const source = readFileSync(join(process.cwd(), "app/pages/page.tsx"), "utf8");
const version = readFileSync(join(process.cwd(), "lib/landing/render-version.ts"), "utf8");

/** `YYYY-MM-DD.N` as one comparable number, so "newer" survives the tenth bump on a day. */
function stamp(version: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})\.(\d+)$/.exec(version);
  if (!match) throw new Error(`ختم مش بصيغة تاريخ: ${version}`);
  return Number(`${match[1]}${match[2]}${match[3]}`) * 1000 + Number(match[4]);
}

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
    // The exact current number belongs to the fingerprint test, which ties it to the HTML the template
    // really produces. Pinning it here too meant every honest bump broke two unrelated tests, which
    // teaches the next person to edit the test instead of raising the stamp. What matters here is that
    // the stamp only ever moves forward.
    expect(stamp(RENDER_VERSION)).toBeGreaterThanOrEqual(stamp("2026-12-31.3"));
    // The reason travels with the number: the next person has to know what they are reprinting.
    expect(version).toContain("landing-pixel-currency");
    expect(version).toContain("currency");
    // And the reason for this bump: the struck price and its badge stopped printing on their own, so a
    // page already out has to come back through «أعد نشر».
    expect(version).toContain("struck price");
    // And for this bump: the shop's type scale and frames reach the pages already out.
    expect(version).toContain("type scale");
  });

  it("شاشة الصفحات بتحسب القديم بالختم في الزرار الجماعي والفردي", () => {
    // The bulk button counts `stale`, which asks `isStaleRender`.
    expect(source).toContain("isStaleRender(row.body)");
    expect(source).toContain("stale.length ? (");
    // The per-row decision moved into `rowActions`, and it has to be handed the same rule the badge shows —
    // otherwise a page with the old form marker keeps its «الفورم الجديد» badge and no way to republish it.
    expect(source).toContain("rowActions(row as PageRow, { currentForm: (row.body?.html ?? \"\").includes(CURRENT_FORM) && !isStaleRender(row.body) })");
    const page = { id: "p1", body: { html: "<div>bundlePrice</div>", slots: { headline: "سطر" } } };
    expect(rowActions(page, { currentForm: false }).republish).toBe(true);
    expect(rowActions(page, { currentForm: true }).republish).toBe(false);
  });
});
