// الحارس: العربي في المتجر مابيتتباعدش.
//
// اتقاس على الحي بعد ما الستايل شيت اتصلّح: `letter-spacing:2.4px` فضل موجود ٦ مرات — مرتين في قاعدة
// الماركي، وأربع مرات **inline** على عناوين الأقسام (الليبل بيوصل من `theme.label.letter` على الـJSX).
// و`letter-spacing` على العربي بيفصل الحروف الموصولة، فالكلمة بتتقرا حروف ورا بعض.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ALL_THEMES, themeById } from "@/lib/store/themes";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("العربي مابيتتباعدش", () => {
  it("كل ثيم بيرجّع ليبل من غير تباعد", () => {
    for (const id of Object.keys(ALL_THEMES)) {
      expect(themeById(id).label.letter, id).toMatch(/^0(px)?$/);
    }
  });

  it("مفيش 2.4px في ستايل المتجر", () => {
    for (const file of ["components/store/marquee.tsx", "components/store/header-client.tsx"]) {
      expect(read(file), file).not.toContain("letter-spacing:2.4px");
      expect(read(file), file).not.toContain("letter-spacing: 2.4px");
    }
  });

  it("الشريط المتحرك بيفضل بلا تباعد بعد أي تعديل", () => {
    expect(read("components/store/marquee.tsx")).toContain("letter-spacing:0");
  });
});
