import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// تصدير الحساب كان بيقرا دور العضو **ومابيستخدمهوش**: كل حساب، حتى المشاهد، بينزّل أوردرات المتجر
// وسلاله وتقييمات عملائه وسجل تدقيقه كامل. الملف ده حق الوصول للبيانات، والدور هو اللي بيحدد حق مين.
//
// الاختبار بيمنع رجوع الشكل: `select(...role...)` من غير تصفية على الدور.
const source = readFileSync(join(process.cwd(), "app/api/account/export/route.ts"), "utf8");

describe("تصدير الحساب بيحترم الدور", () => {
  it("الدور بيتقرا", () => {
    expect(source).toMatch(/select\("workspace_id,role/);
  });

  it("الأقسام المربوطة بمساحة بتنزل للمالك والمحرّر بس", () => {
    expect(source, "مفيش تصفية على الدور").toContain("editorSpaceIds");
    expect(source).toMatch(/row\.role === "owner" \|\| row\.role === "editor"/);
    // المساحات اللي بيتقرا منها هي نفسها المفلترة — مش كل العضويات.
    expect(source, "القراية لسه على كل العضويات").toMatch(/const spaceIds = editorSpaceIds;/);
  });

  it("المشاهد مابياخدش فريق المساحة", () => {
    expect(source, "قسم الفريق مفتوح للمشاهد").toMatch(/section\.key === "team" && editorSpaceIds\.length === 0/);
  });
});
