// «التشغيل وقف عند agent_8: مخرجات المرحلة ماتسجلتش — مفيش صف رجع من القاعدة» على مساحتين.
//
// الجذر: `0029_stage_outputs_project` ضاف `project_id` وخلّاه NOT NULL، والراوت كان بيدخل من غيره —
// فالقاعدة بترفض الإدخال برسالتها، والراوت كان بيقول «مفيش صف» ويخفي الرسالة الحقيقية.
//
// والتلاتة اللي الحارس بيثبتهم: العمود بيتبعت · الإعادة بتكتب فوق مش بتخبط في UNIQUE · ورسالة الفشل
// بتحمل كلام القاعدة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { writeFailure } from "./bookkeeping";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const route = read("app/api/runs/route.ts");

describe("مخرجات المرحلة بتتسجل", () => {
  it("بـproject_id — العمود NOT NULL من 0029", () => {
    const migration = read("supabase/migrations/0029_stage_outputs_project.sql");
    expect(migration).toContain("alter column project_id set not null");
    const write = route.slice(route.indexOf('from("stage_outputs").upsert'), route.indexOf('}, { onConflict: "run_stage_id" }'));
    expect(write).toContain("project_id: projectId");
    expect(write).toContain("run_stage_id: stageId");
  });

  it("والإعادة بتكتب فوق نفس المرحلة بدل ما تخبط في UNIQUE(run_stage_id)", () => {
    expect(route).toContain('{ onConflict: "run_stage_id" }');
  });

  it("والفشل بيقول كلام القاعدة، مش «مفيش صف» بس", () => {
    expect(writeFailure("مخرجات المرحلة ماتسجلتش", { message: "null value in column project_id" })).toContain("null value in column project_id");
    expect(writeFailure("مخرجات المرحلة ماتسجلتش", null)).toContain("مفيش صف رجع من القاعدة");
    expect(route).toContain("writeFailure(");
  });

  it("والسجل بيتكتب بحساب الخدمة، مش بتوكن المستخدم", () => {
    // الصلاحية بتتأكد عند الباب؛ بعد كده الكتابة سجل تنفيذ السيرفر.
    expect(route).toContain("runWriter()");
    for (const table of ["runs", "run_stages", "stage_outputs"]) {
      expect(route).toContain(`db.from("${table}")`);
    }
    expect(read("lib/runs/bookkeeping.ts")).toContain("SUPABASE_SERVICE_KEY");
  });
});
