// The shop rendered in the browser's default font and every paragraph at 16px.
//
// The storefront's `:root` block wrote the body size into `--st-body`, which already held the font family:
// the later declaration won, so `--st-body` was the string "16px". `font-family: var(--st-body)` was
// therefore invalid and ignored, and the body rule — reading a variable that was never defined,
// `--st-body-size` — fell back to 16px on every screen, including a 1425-pixel desktop.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const shell = readFileSync(join(process.cwd(), "components/store/header-client.tsx"), "utf8");
// The block is one line and full of ${…} interpolations, so a brace scan would cut it short.
const root = shell.slice(shell.indexOf(":root{--st-display")).split("\n")[0];

describe("حجم نص المتن", () => {
  it("اسمين مختلفين: واحد للخط وواحد للمقاس", () => {
    expect(root).toContain("--st-body:${theme.font}");
    expect(root).toContain("--st-body-size:${theme.body.size}px");
    // The collision that broke the font family.
    expect(root).not.toContain("--st-body:${theme.body.size}px");
  });

  it("القاعدة بتقرا المقاس من المتغيّر الصح", () => {
    expect(shell).toContain("font-size: var(--st-body-size, 16px)");
    expect(shell).toContain("font-family:var(--st-body)");
  });

  it("الديسكتوب مالوش نص أصغر من 17", () => {
    // Measured in a browser: 17px at 1440, 16px at 520, line-height 29.75px from the theme's 1.75.
    expect(shell).toContain("@media (min-width: 900px)");
    expect(shell).toContain("max(var(--st-body-size, 16px), 17px)");
    // The floor comes after the base rule, in the same stylesheet, so it wins on a tie.
    expect(shell.indexOf("max(var(--st-body-size, 16px), 17px)")).toBeGreaterThan(shell.indexOf("font-size: var(--st-body-size, 16px)"));
  });
});
