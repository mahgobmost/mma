// رن خلص مايولّدش رن تاني، ورن شغال يتوقف لما يتطلب.
//
// اتقاس على الحي: آخر نداء في سلسلة وصلت ٢٠ من ٢٠ بدأ تشغيلة جديدة (`ee4782b6`) على نفس المشروع من غير
// ما حد يطلبها — كل رن ناجح بيولّد رن، والكوتة بتتصرف على شغل مش مطلوب. السبب: الشاشة كانت بتمسح رقم
// التشغيلة بعد كل رد، فالنداء اللي بعده بيوصل بلا رقم فيبدأ تشغيلة جديدة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const start = readFileSync(join(root, "components/start-run.tsx"), "utf8");
const cancel = readFileSync(join(root, "app/api/runs/cancel/route.ts"), "utf8");

describe("التشغيلة بتفضل هي هي", () => {
  it("رقم التشغيلة بيتنقل بين الاستدعاءات، مش بيتمسح", () => {
    // المسح كان `continueRunId = "";` قبل كل نداء — وده اللي بيفتح تشغيلة جديدة.
    expect(start).toContain("continueRunId = body.runId || continueRunId;");
    // التهيئة قبل الحلقة مسموحة (`let continueRunId = ""`)، والمسح بين النداءات لأ.
    expect(start).not.toMatch(/continueRunId = "";\n\s*if \(!res\.ok/);
  });
});

describe("والتشغيلة الشغالة تتوقف", () => {
  it("الراوت بيقفل الرن بحالة مسموحة", () => {
    expect(cancel).toContain('status: "canceled"');
    expect(cancel).toContain('"queued", "running", "paused_approval", "paused_quota"');
  });

  it("وبيسأل عن الدور قبل ما يقفل", () => {
    expect(cancel).toContain("canEditWorkspace(");
    expect(cancel).toContain("forbiddenEdit()");
  });

  it("ومايسيبش مرحلة `running` على رن مقفول", () => {
    expect(cancel).toContain('.eq("status", "running")');
    expect(cancel).toContain('status: "flagged"');
  });

  it("والكتابة بتتأكد من صف راجع، مش من error بس", () => {
    expect(cancel).toContain("run_moved");
  });
});
