// الحارس: مقاسات الماركي زي المرجع (شريط ٤٧px · نص ١٥.٥/٧٠٠ · فاصل نقطة · دورة ٣٠ ثانية).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "components/store/marquee.tsx"), "utf8");

describe("الماركي", () => {
  it("المقاسات من المرجع", () => {
    expect(css).toContain("font-size:15.5px");
    expect(css).toContain("font-weight:700");
    expect(css).toContain("animation:st-marquee 30s linear infinite");
    expect(css).toContain("padding:13px 34px 13px 0");
  });

  it("الألوان من الثيم، والفاصل من نص الأكسنت مش لون محروق", () => {
    expect(css).toContain("background:var(--st-accent)");
    expect(css).toContain("color:var(--st-accent-ink)");
    expect(css).not.toMatch(/#1E2A5A|#A8834A/);
  });

  it("الحركة بتقف للي طالب حركة أقل", () => {
    expect(css).toContain("prefers-reduced-motion:reduce");
  });
});
