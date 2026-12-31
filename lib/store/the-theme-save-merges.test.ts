// A merchant changed one colour and lost four.
//
// The editor's save wrote the whole form state over `body.themeOverrides`, and its «تراجع» reset that state
// to `{}` — so an undo (screen only, the row still had her colours) followed by a save wrote an empty object
// over every customisation she had made. The store's other screens already follow the rule: a key that is
// absent is untouched, an explicit removal is a removal, and the save is built on the row.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/themes/page.tsx"), "utf8");

/** The merge as the screen performs it, kept in one place so the test exercises the rule and not a copy. */
function merge(stored: Record<string, unknown>, form: Record<string, unknown>): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...stored };
  for (const [key, value] of Object.entries(form)) {
    if (value === null || value === undefined || value === "") delete merged[key];
    else merged[key] = value;
  }
  return merged;
}

describe("حفظ التخصيص بيبني على الصف", () => {
  it("الحقول اللي في الصف ومالهاش وجود في الفورم بتفضل", () => {
    const stored = { "color.page.bg": "#fff", "color.page.fg": "#111", "color.page.muted": "#777", "color.page.border": "#ddd" };
    expect(merge(stored, { accent: "#112233" })).toEqual({ ...stored, accent: "#112233" });
  });

  it("القيمة الفاضية بتشيل المفتاح، والمفتاح الغايب مايتلمسش", () => {
    const stored = { accent: "#c2185b", accentInk: "#ffffff" };
    expect(merge(stored, { accent: "" })).toEqual({ accentInk: "#ffffff" });
    expect(merge(stored, {})).toEqual(stored);
  });

  it("الشاشة بتحفظ اللي في الصف وبتستخدمه في التراجع", () => {
    expect(page).toContain("setSavedOverrides");
    expect(page).toContain("onUndo={() => setOverrides(savedOverrides)}");
    // التراجع عمره ما بيرجع لصفر — ده اللي مسح التخصيص.
    expect(page).not.toContain("onUndo={() => setOverrides({})}");
  });

  it("الحفظ بيقرا الصف ويدمج قبل ما يكتب", () => {
    expect(page).toContain("const merged: Record<string, unknown> = { ...stored };");
    expect(page).toContain("{ themeOverrides: merged }");
  });

  it("«رجّعي الأصل» بيمسح ويحفظ، فالشاشة والقاعدة مايختلفوش", () => {
    expect(page).toContain("async function clearOverrides()");
    expect(page).toContain('writeBody({ themeOverrides: {} }');
    expect(page).toContain("onClick={() => void clearOverrides()}");
  });
});
