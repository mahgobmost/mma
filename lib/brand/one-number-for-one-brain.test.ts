// «امتلاء البرين» كان رقمين لحاجة واحدة: `/project` بيقول ١ من ٩٦ و`/kpi` بيقول ٠ من ٩٦. السبب إن
// `/kpi` كان بيقرا المشروع من `?id=` بس — ومن القايمة (من غير id) مكنش عنده مشروع أصلًا، فبيعدّ صفر.
// القاعدة: المشروع بيتحل بنفس الدالة في الشاشتين، والحساب دالة واحدة (`completeness`).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const kpi = readFileSync(join(root, "app/kpi/page.tsx"), "utf8");
const project = readFileSync(join(root, "app/project/page.tsx"), "utf8");

describe("رقم واحد لبرين واحد", () => {
  it("الشاشتين بيحسبوا بنفس الدالة", () => {
    for (const text of [kpi, project]) {
      expect(text).toContain("completeness(");
      expect(text).toContain("@/lib/brand-brain/rules");
    }
  });

  it("`/kpi` بيحل المشروع من نفس دالة المشاريع، مش من `?id=` بس", () => {
    expect(kpi).toContain("activeProjectId(");
    expect(kpi).toContain("const fromLink =");
    // الترتيب: اللينك الأول، وبعده المشروع المختار.
    expect(kpi.indexOf("fromLink ||")).toBeGreaterThan(-1);
  });

  it("والمساحة في الشاشتين من نفس الدالة", () => {
    expect(kpi).toContain("activeWorkspaceId(");
    expect(project).toContain("brand_brain_field_defs");
  });
});
