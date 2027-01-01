// «امتلاء البرين» كان رقمين لحاجة واحدة: `/project` بيقول ١ من ٩٦ و`/kpi` بيقول ٠ من ٩٦. السبب إن
// `/kpi` كان بيقرا المشروع من `?id=` بس — ومن القايمة (من غير id) مكنش عنده مشروع أصلًا، فبيعدّ صفر.
// القاعدة: المشروع بيتحل بنفس الدالة في الشاشتين، والحساب دالة واحدة (`completeness`).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { brainCoverage, coveragePart } from "@/lib/brand-brain/coverage";
import { completeness, type FieldRow } from "@/lib/brand-brain/rules";

const root = process.cwd();
const kpi = readFileSync(join(root, "app/kpi/page.tsx"), "utf8");
const project = readFileSync(join(root, "app/project/page.tsx"), "utf8");

describe("رقم واحد لبرين واحد", () => {
  it("الشاشتين بيحسبوا بنفس الدالة", () => {
    // `/kpi` بياخد الرقم من `brainCoverage` المشتركة، و`/project` من `completeness` اللي جواها —
    // نفس الحساب بالحرف، والحارس اللي تحت بيثبت إن الاتنين بيدّوا نفس العدد على نفس البيانات.
    expect(kpi).toContain("brainCoverage(");
    expect(kpi).toContain("@/lib/brand-brain/coverage");
    expect(project).toContain("completeness(");
    expect(project).toContain("@/lib/brand-brain/rules");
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

describe("نفس البرين = نفس الرقم في الشاشتين", () => {
  it("مسار /kpi (brainCoverage) ومسار /project (completeness) بيدّوا نفس العدد", async () => {
    const sections = [
      { key: "company", label: "الشركة" },
      { key: "offers", label: "العروض" },
    ];
    const defs = [
      { section_key: "company", field_key: "brand_name", label: "اسم البراند" },
      { section_key: "company", field_key: "about", label: "نبذة" },
      { section_key: "offers", field_key: "offers", label: "العروض" },
    ];
    const rows: FieldRow[] = [
      { section_key: "company", field_key: "brand_name", item_key: "default", value: "QA", tag: "FACT", source: "تقرير", confidence: "high" },
      { section_key: "company", field_key: "about", item_key: "default", value: "", tag: "MISSING", source: null, confidence: null },
      { section_key: "offers", field_key: "offers", item_key: "default", value: "خصم", tag: "FACT", source: "عرض", confidence: "medium" },
    ];
    const reader = {
      from(table: string) {
        const chain = {
          eq: () => chain,
          order: () => chain,
          limit: () => chain,
          then: (resolve: (v: unknown) => unknown) =>
            Promise.resolve({
              data: table === "brand_brain_sections" ? sections : table === "brand_brain_field_defs" ? defs : rows,
              error: null,
            }).then(resolve),
        };
        return { select: () => chain };
      },
    };
    // مسار /kpi
    const coverage = await brainCoverage(reader as never, "p1");
    expect(coverage.error).toBeNull();
    const kpiNumber = coveragePart(coverage.full!.sections);

    // مسار /project
    const sectionLikes = sections.map((section) => ({
      key: section.key,
      label: section.label,
      fields: defs.filter((def) => def.section_key === section.key).map((def) => ({ key: def.field_key, label: def.label, question: "" })),
    }));
    const projectNumber = completeness(rows, sectionLikes);

    expect(kpiNumber.filled).toBe(projectNumber.done);
    expect(kpiNumber.total).toBe(projectNumber.total);
    expect(kpiNumber.filled).toBe(2);
  });

  it("قراية فاشلة بتدّي `null` مش صفر", async () => {
    const broken = {
      from() {
        const chain = {
          eq: () => chain,
          order: () => chain,
          limit: () => chain,
          then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { message: "boom" } }).then(resolve),
        };
        return { select: () => chain };
      },
    };
    const out = await brainCoverage(broken as never, "p1");
    expect(out.full).toBeNull();
    expect(out.error).toBe("boom");
  });
});
