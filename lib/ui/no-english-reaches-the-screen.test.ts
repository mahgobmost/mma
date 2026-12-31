// «Failed to fetch» on a merchant's screen is the browser talking to itself.
//
// The one place a message is turned into words is `lib/ui/error-text.ts`. It already translated the database's
// refusals and the network for writes; a failed read — and a save wrapped in a catch — went through
// `humanError`, which had no rule for the browser's own error, so the English reached the screen.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { humanError, humanWriteError } from "./error-text";

const source = readFileSync(join(process.cwd(), "lib/ui/error-text.ts"), "utf8");

describe("مفيش نص إنجليزي تقني على الشاشة", () => {
  it("«Failed to fetch» بقت جملة عربية", () => {
    for (const raw of ["Failed to fetch", "TypeError: Failed to fetch", "NetworkError when attempting to fetch resource.", "Load failed", "The operation was aborted."]) {
      expect(humanError(new Error(raw))).toContain("النت قطع");
      expect(humanWriteError(new Error(raw))).toContain("النت قطع");
    }
  });

  it("الرسالة بتقول اللي حصل واللي يعمله، ومابتضيّعش اللي اتكتب", () => {
    const said = humanError(new TypeError("Failed to fetch"));
    expect(said).toContain("جرّب تاني");
    expect(said).toContain("لسه على الشاشة");
  });

  it("الأصل التقني بيتسجل في اللوج مش بينشال", () => {
    expect(source).toContain('console.error("[read failed]", raw)');
  });

  it("رسالة عربية مكتوبة بإيد مابتتغيرش", () => {
    expect(humanError(new Error("المنتج مش موجود في مساحتك."))).toBe("المنتج مش موجود في مساحتك.");
  });
});
