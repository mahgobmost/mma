import { describe, expect, it } from "vitest";
import { applyTheme, parseTheme, pickTheme, themeLabel } from "./theme-copy";

const PAGE = {
  headline: "ساعة الترا",
  price: "699",
  order: "hero,offer,faq",
  font: "cairo",
  fontSize: "16",
  palette: "wine",
  accentColor: "#7a1f2b",
  h1Size: "30",
  h1Weight: "800",
  radius: "12",
};

describe("copying a theme", () => {
  it("carries the look and leaves the words, the price and the sections behind", () => {
    const theme = pickTheme(PAGE);
    expect(theme.font).toBe("cairo");
    expect(theme.palette).toBe("wine");
    expect(theme.accentColor).toBe("#7a1f2b");
    expect(theme.h1Size).toBe("30");
    expect(theme.headline).toBeUndefined();
    expect(theme.price).toBeUndefined();
    expect(theme.order).toBeUndefined();
  });

  it("copies only the colours, or only the type, when that is what was asked for", () => {
    const colours = pickTheme(PAGE, "colors");
    expect(colours.palette).toBe("wine");
    expect(colours.font).toBeUndefined();
    const type = pickTheme(PAGE, "type");
    expect(type.font).toBe("cairo");
    expect(type.h1Weight).toBe("800");
    expect(type.palette).toBeUndefined();
  });

  it("applies the theme onto another page without touching its own content", () => {
    const other = { headline: "سيروم", price: "399", font: "tajawal", palette: "navy" };
    const next = applyTheme(other, pickTheme(PAGE));
    expect(next.font).toBe("cairo");
    expect(next.palette).toBe("wine");
    expect(next.headline).toBe("سيروم");
    expect(next.price).toBe("399");
  });

  it("refuses to let a pasted settings object rewrite the copy", () => {
    const next = applyTheme({ headline: "سيروم" }, { headline: "مسحوبة", font: "cairo" });
    expect(next.headline).toBe("سيروم");
    expect(next.font).toBe("cairo");
  });

  it("reads back a theme it wrote, and says what it holds in one line", () => {
    const text = JSON.stringify(pickTheme(PAGE));
    const parsed = parseTheme(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(themeLabel(parsed.theme)).toContain("خط cairo");
  });

  it("says so when the pasted text is not a theme", () => {
    expect(parseTheme("not json").ok).toBe(false);
    const nothing = parseTheme(JSON.stringify({ headline: "سيروم", price: "399" }));
    expect(nothing.ok).toBe(false);
  });
});
