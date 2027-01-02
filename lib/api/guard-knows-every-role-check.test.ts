import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// الحارس بيسأل: هل `qa-write-routes.mjs` عارف كل الأشكال اللي فحص الدور بيتكتب بيها في المشروع؟
//
// السبب إن الاختبار ده موجود: النسخة الأولى من السكربت كانت بتدوّر على `canEditWorkspace(`/`editorOf(`
// بس، وملقتش `resolveWorkspace(` — اللي هي **الفعل** اللي بيمنع الـviewer فعلًا (`EDIT_ROLES`). النتيجة
// إنها طلّعت ثمانية راوتس سليمة كأنهم عيب. الحارس اللي بيفوّت حماية حقيقية بيكسب ثقة كدبة، فهو أسوأ من
// مفيش حارس. الاختبار ده بيفشل لو شكل من الأشكال اتشال من قايمة السكربت.
const script = readFileSync(join(process.cwd(), "scripts", "qa-write-routes.mjs"), "utf8");

const FORMS: Array<[string, string]> = [
  ["resolveWorkspace(", "الحارس الأساسي: بيفلتر العضوية على EDIT_ROLES ويرفض الـviewer بـ403"],
  ["canEditWorkspace(", "فحص الدور اللي بياخد المتصل والمساحة"],
  ["editorOf(", "فحص الدور على قايمة العضوية"],
  ["editorWorkspaceIds", "قايمة المساحات القابلة للتعديل"],
];

describe("حارس راوتس الكتابة بيعرف كل أشكال فحص الدور", () => {
  for (const [form, why] of FORMS) {
    it(`بيعرف ${form} — ${why}`, () => {
      expect(script).toContain(form);
    });
  }

  it("وبيمسك فحص الدور المكتوب جوّه الراوت كمان (role === \"viewer\" ونظايرها)", () => {
    expect(script).toMatch(/role\\s*\(===|!==|==|!=\)\\s*\[?"?'?\(viewer\|owner\)/);
  });

  it("وبيسأل عن مين بينادي الراوت مش `callerOf` وحدها", () => {
    expect(script).toContain("auth.getUser()");
  });

  it("والاستثناءات كلها ليها سبب مكتوب أطول من ٢٠ حرف", () => {
    const baseline = JSON.parse(
      readFileSync(join(process.cwd(), "lib", "api", "workspace-write-baseline.json"), "utf8"),
    ) as Record<string, string>;
    for (const [route, reason] of Object.entries(baseline)) {
      expect(reason.length, `الاستثناء ${route} بلا سبب كافي`).toBeGreaterThan(20);
    }
  });
});
