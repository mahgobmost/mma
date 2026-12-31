// The phone rule that makes every control 44px tall also overrode the size of controls that must stay
// small: a slider dot drawn 8px was painted 8×44, and each fix was an `!important` in a component. A
// blanket rule with no way out is a rule that gets fought, not followed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "app/globals.css"), "utf8");

describe("the 44px phone rule", () => {
  it("still makes the ordinary control a fingertip tall", () => {
    expect(css).toContain(':where(button, .btn, .chip, a[role="button"], [role="button"]):not([data-compact])');
    expect(css).toContain("min-height: 44px;");
  });

  it("lets a control opt out and keep its own size", () => {
    expect(css).toContain(":where([data-compact]) {");
    expect(css).toContain("min-height: 0;");
    // And the target stays a fingertip even when the mark does not: the padding is the hit area.
    expect(css).toContain(':where([data-compact])::after');
    expect(css).toContain("inset: -12px;");
  });
});
