// «شغّل المشروع — 2 تشغيلة — خلص» و«المخرجات — 1 مخرج مرحلة — خلص» بعد تشغيلتين **فاشلتين** عند أول
// وكيل وبراند برين ١ من ٩٦. الخطوة بتقفل على صف، والصف بيتكتب قبل الشغل.
//
// القاعدة: الخطوة بتقفل على **تشغيلة ناجحة** (`runs.status = 'done'`) و**مخرج فعلي** (`stage_outputs`)،
// مش على وجود صفوف.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/onboarding/page.tsx"), "utf8");

describe("دليل البداية بيقفل على الشغل", () => {
  it("«شغّل المشروع» بتعدّ التشغيلات الناجحة بس", () => {
    const at = page.indexOf('from("runs")');
    const runsRead = page.slice(at, at + 400);
    expect(runsRead).toContain('.eq("status", "done")');
    expect(page).toContain('detail: state.runs > 0 ? `${state.runs} تشغيلة كاملة`');
  });

  it("«المخرجات» بتعدّ مخرجات المشروع، مش مراحل", () => {
    const at = page.indexOf('from("stage_outputs")');
    const outputsRead = page.slice(at, at + 400);
    expect(outputsRead).toContain('.eq("project_id", projectId)');
    expect(page).not.toContain('from("stage_outputs").select("id", { count: "exact", head: true }).eq("workspace_id", ws)');
  });

  it("ومفيش مشروع = صفر، مش قراية على مستوى المساحة", () => {
    expect(page).toContain('projectId\n        ? sb.from("stage_outputs")');
  });
});
