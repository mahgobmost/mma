import { describe, expect, it } from "vitest";
import { customCssBlock, sanitizeCss, scopeCss } from "./custom-code";

describe("custom css", () => {
  it("keeps a rule inside its own section", () => {
    expect(scopeCss(".price{color:red}", '[data-block="hero"]')).toBe('[data-block="hero"] .price{color:red}');
  });

  it("scopes every selector in a list, and the rules inside a media query", () => {
    const out = scopeCss(".a,.b{color:red}@media (max-width:600px){.c{display:none}}", '[data-block="offer"]');
    expect(out).toContain('[data-block="offer"] .a,[data-block="offer"] .b{color:red}');
    expect(out).toContain('@media (max-width:600px){[data-block="offer"] .c{display:none}}');
  });

  it("refuses a rule that would restyle the whole document", () => {
    expect(scopeCss(":root{--accent:#000}", '[data-block="hero"]')).toBe("");
    expect(scopeCss("body{display:none}", '[data-block="hero"]')).toBe("");
  });

  it("cannot be used to close the style element or load a stylesheet", () => {
    expect(sanitizeCss("a{color:red}</style><script>alert(1)</script>")).not.toContain("<");
    expect(sanitizeCss("@import url(https://evil.test/x.css);a{color:red}")).not.toContain("@import");
    expect(sanitizeCss("a{background:url(javascript:alert(1))}")).not.toContain("javascript:");
  });

  it("keeps the page's own css unscoped and the sections' css scoped", () => {
    const block = customCssBlock(".closing{opacity:.5}", { hero: ".price{color:red}" });
    expect(block).toContain(".closing{opacity:.5}");
    expect(block).toContain('[data-block="hero"] .price{color:red}');
  });

  it("adds nothing when nobody wrote any css", () => {
    expect(customCssBlock(undefined, undefined)).toBe("");
    expect(customCssBlock("   ", {})).toBe("");
  });
});
