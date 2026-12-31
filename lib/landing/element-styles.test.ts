import { describe, expect, it } from "vitest";
import { cleanElementStyles, cssForElementStyles, describeElementStyle, normalizeElementStylesOption, setElementStyle } from "./element-styles";

describe("per-element control", () => {
  it("writes one rule for the element that was changed and nothing else", () => {
    const styles = setElementStyle({}, "h1", { size: "42px", color: "#7a1f2b", weight: "800" });
    expect(cssForElementStyles(styles)).toBe("h1{font-size:42px;font-weight:800;color:#7a1f2b}");
  });

  it("keeps each element's own rule separate", () => {
    const styles = setElementStyle(setElementStyle({}, "h1", { size: "42px" }), "btn", { color: "#ffffff" });
    const css = cssForElementStyles(styles);
    expect(css).toContain("h1{font-size:42px}");
    expect(css).toContain(".btn{color:#ffffff}");
  });

  it("refuses anything that is not a colour, a length, a weight or an alignment", () => {
    const styles = setElementStyle({}, "h1", {
      color: "url(javascript:alert(1))",
      size: "42px;}body{display:none",
      weight: "bold",
      align: "middle",
    });
    expect(styles.h1).toBeUndefined();
    expect(cssForElementStyles(styles)).toBe("");
  });

  it("moves an element across the page with inline margins and a width", () => {
    const styles = setElementStyle({}, "h1", { marginInlineStart: "24px", marginInlineEnd: "8px", maxWidth: "420px" });
    const css = cssForElementStyles(styles);
    expect(css).toContain("margin-inline-start:24px");
    expect(css).toContain("margin-inline-end:8px");
    expect(css).toContain("max-width:420px");
    expect(describeElementStyle(styles.h1)).toContain("أقصى عرض 420px");
  });

  it("lets a width be lifted, and still refuses a width that is not a length", () => {
    expect(setElementStyle({}, "h1", { maxWidth: "none" }).h1?.maxWidth).toBe("none");
    expect(setElementStyle({}, "h1", { maxWidth: "100%;}body{" }).h1).toBeUndefined();
    expect(setElementStyle({}, "h1", { marginInlineStart: "calc(1px)" }).h1).toBeUndefined();
  });

  it("refuses an element that is not on the page", () => {
    expect(setElementStyle({}, "iframe", { size: "10px" })).toEqual({});
  });

  it("clears a property when it is emptied instead of writing an empty declaration", () => {
    const one = setElementStyle({}, "h1", { size: "42px", color: "#000000" });
    const two = setElementStyle(one, "h1", { color: "" });
    expect(two.h1).toEqual({ size: "42px" });
  });

  it("drops junk that arrives from storage or a paste", () => {
    const clean = cleanElementStyles({ h1: { size: "42px", color: "red" }, nope: { size: "10px" }, btn: "big" });
    expect(clean).toEqual({ h1: { size: "42px" } });
  });

  it("says what is set on an element in one line", () => {
    expect(describeElementStyle({ size: "42px", color: "#7a1f2b" })).toBe("حجم 42px · #7a1f2b");
    expect(describeElementStyle(undefined)).toBe("مفيش تغيير على العنصر ده");
  });
});

describe("per-element overrides reaching the page", () => {
  it("reads a JSON string from a settings record, and ignores junk", () => {
    expect(normalizeElementStylesOption('{"h1":{"size":"42px"}}')).toEqual({ h1: { size: "42px" } });
    expect(normalizeElementStylesOption("{oops")).toEqual({});
    expect(normalizeElementStylesOption("")).toEqual({});
    expect(normalizeElementStylesOption({ btn: { color: "#ffffff" } })).toEqual({ btn: { color: "#ffffff" } });
  });
});
