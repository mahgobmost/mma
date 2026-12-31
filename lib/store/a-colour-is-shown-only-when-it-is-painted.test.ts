// The screen said «باينة على المتجر» and the shop painted a different colour.
//
// The read-back looked for the saved hex anywhere in the page — and it was there, in a place that does not
// paint: the merchant read «1 من 1» while twenty-two elements rendered `rgb(15,107,79)` and `--accent` on
// `:root` said `#00674d`. A success message that is wrong is worse than the defect: it tells her the work
// is done and she leaves.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { paintedAccent } from "./painted";

describe("measuring a colour on the shop", () => {
  it("reads the variables the storefront actually paints from", () => {
    const html = `<div style="--st-accent:#1E4034;--st-paper:#fff"></div>`;
    expect(paintedAccent(html)).toBe("#1e4034");
  });

  it("does not count a colour that only appears in a payload or a comment", () => {
    const html = `<script>{"themeOverrides":{"accent":"#1E4034"}}</script><div style="--st-accent:#0F6B4F"></div>`;
    expect(paintedAccent(html)).toBe("#0f6b4f");
  });

  it("answers nothing when the page carries no accent at all", () => {
    expect(paintedAccent("<p>مفيش</p>")).toBeNull();
  });
});

describe("the sentence the merchant reads", () => {
  const page = readFileSync(join(process.cwd(), "app/themes/page.tsx"), "utf8");

  it("claims the colour is on the shop only when the painted accent is the one she saved", () => {
    expect(page).toContain("paintedAccent(");
    expect(page).toContain("هو اللي المتجر بيرسمه دلوقتي");
    expect(page).not.toContain("والألوان الجديدة باينة على المتجر");
    // The old check: the hex anywhere in the page.
    expect(page).not.toContain("const seen = hexes.filter((hex) => lower.includes(hex.toLowerCase()));");
  });
});
