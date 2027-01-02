// الحارس: صورة الهيرو حادة — تعتيم واحد من جهة النص، بلون الثيم، مش طبقتين غامقتين.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const hero = readFileSync(join(process.cwd(), "components/store/hero.tsx"), "utf8");

describe("هيرو الصورة", () => {
  it("مفيش لون تعتيم مثبّت ولا طبقة فوق طبقة", () => {
    expect(hero).not.toContain("rgba(58,22,36");
    expect(hero).not.toMatch(/blur\(/);
  });

  it("التعتيم من حبر الثيم وبدرجات أخف", () => {
    // تعتيم صورة الهيرو بقى بلون الثيم (الأكسنت) بدرجات، والتدرّج بيوصل لشفاف.
    expect(hero).toMatch(/withAlpha\(theme\.(ink|accent), 0\.78\)/);
    expect(hero).toContain("withAlpha(theme.ink, 0)");
  });

  it("تدرّج الكولاج بيوصل للشفاف", () => {
    // التدرّج بقى بلون حبر الثيم بدل الكحلي المثبّت، وبيوصل لشفاف كامل عند الحافة.
    expect(hero).toContain("withAlpha(theme.ink, 0)");
    expect(hero).not.toContain("rgba(10,14,30");
  });
});
