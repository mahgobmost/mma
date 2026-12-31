// «٧١» و«٩٦» على شاشتين لنفس الحاجة: العدد اللي المستخدم بيشوفه لازم ييجي من مكان واحد.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("عدد حقول البراند برين", () => {
  it("صفحة البراند بتعدّ من القاعدة", () => {
    const project = read("app/project/page.tsx");
    expect(project).toContain('sb.from("brand_brain_sections")');
    expect(project).toContain('sb.from("brand_brain_field_defs")');
  });

  it("الأونبوردنغ بتعدّ من نفس القاعدة، مش من كتالوج الكود", () => {
    const onboarding = read("app/onboarding/page.tsx");
    expect(onboarding).toContain('sb.from("brand_brain_field_defs")');
    // الكتالوج بقى احتياطي لو القراية فشلت، مش المصدر.
    expect(onboarding).toContain("?? ALL_FIELDS.length");
    expect(onboarding).not.toContain("من ${ALL_FIELDS.length} حقل");
  });
});
