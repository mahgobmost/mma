// A blank tab reads as «the shop was deleted».
//
// «افتحي المتجر ↗» was a `window.open` from a click handler, and it came up on about:blank: no address, no
// error, nothing to click — the merchant cannot tell a broken button from a shop that is gone. A real link
// cannot open blank, and when there is no published slug the control says why instead of opening nothing.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/themes/page.tsx"), "utf8");

describe("افتحي المتجر", () => {
  it("لينك حقيقي، مش window.open — وفي نفس التاب", () => {
    expect(source).not.toContain("window.open(");
    // كان `target="_blank"`: تاب جديد من غير أي ضمان إنه هيلاقي صفحة، واتقاس على الحي إنه طلع فاضي
    // (`about:blank`) في ٣ محاولات من ٥. اللينك الحقيقي في نفس التاب مابيطلعش فاضي أبدًا.
    expect(source).toMatch(/<a href=\{`\/s\/\$\{slug\}`\} rel="noopener"/);
    expect(source).not.toContain('target="_blank"');
  });

  it("من غير لينك منشور: الزرار مقفول ومكتوب السبب", () => {
    expect(source).toContain("data-open-store-disabled");
    expect(source).toContain("المتجر مش منشور على لينك لسه");
  });

  it("السبب ظاهر في الصفحة، مش في tooltip بس", () => {
    // A disabled button's `title` never shows on a phone.
    // A state that stops the screen does not remove itself: the banner is `sticky`.
    expect(source).toMatch(/<Banner sticky tone="warning" title="المتجر مش منشور على لينك لسه">/);
  });
});
