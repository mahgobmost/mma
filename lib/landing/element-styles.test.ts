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
