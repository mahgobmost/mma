// الحصة اليومية بتخلص في نص اليوم، والسلسلة ٢٠ مرحلة. الرسالة اللي بيقراها المستخدم كانت بتقول
// «الرن هيكمّل من نفس المرحلة» — والكود مكانش بيعمل كده: كان بيسجّل الرن «فشل» وأول ضغطة بعدها
// بتبدأ من المرحلة ١ وتحرق اللي خلص. الحارس ده بيثبت التلاتة: الوقوف عند مرحلة معروفة، والاستئناف
// من بعدها، وإن الرن يقول كام مرحلة هيمشي قبل ما يبدأ.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resumeIsComplete, resumePoint } from "./resume";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const route = read("app/api/runs/route.ts");

const order = ["agent_8", "agent_9", "agent_10", "agent_24", "agent_11"];

const done = (stages: number[]) => stages.map((stageNo) => ({ stage_no: stageNo, agent_key: order[stageNo - 1]!, status: "done" }));

describe("الرن اللي وقف على الكوتة بيكمّل من مكانه", () => {
  it("خلّص ٣: بيبدأ من الرابعة", () => {
    const point = resumePoint(order, done([1, 2, 3]));
    expect(point.startIndex).toBe(3);
    expect(point.skipped).toEqual([1, 2, 3]);
    expect(resumeIsComplete(point, order)).toBe(false);
  });

  it("مفيش مراحل خلصت: بيبدأ من الأول", () => {
    expect(resumePoint(order, [])).toEqual({ startIndex: 0, skipped: [] });
    expect(resumePoint(order, [{ stage_no: 1, agent_key: "agent_8", status: "flagged" }])).toEqual({ startIndex: 0, skipped: [] });
  });

  it("مرحلة ناقصة في النص: الوقف عند أول فجوة، مش عند آخر مرحلة خلصت", () => {
    // ١ و٢ خلصوا و٣ لأ و٤ خلصت — الاعتماد على ٤ معناه مرحلة بتقرا مخرجات ٣ اللي مش موجودة.
    const point = resumePoint(order, [...done([1, 2]), ...done([4])]);
    expect(point.startIndex).toBe(2);
    expect(point.skipped).toEqual([1, 2]);
  });

  it("مرحلة مسجّلة «خلصت» في ترتيب تاني مش دليل: البادئة بتقف", () => {
    const point = resumePoint(order, [{ stage_no: 1, agent_key: "agent_11", status: "done" }]);
    expect(point.startIndex).toBe(0);
  });

  it("الكل خلص: الرن يتقفل بدل ما يعيد", () => {
    const point = resumePoint(order, done([1, 2, 3, 4, 5]));
    expect(point.startIndex).toBe(5);
    expect(resumeIsComplete(point, order)).toBe(true);
  });

  it("الراوت بيوقف عند مرحلة ويقول رقمها من العدد الكلي، ويحفظ الرن قابل للاستئناف", () => {
    expect(route).toContain('result.reason === "quota_exhausted"');
    expect(route).toContain("الكوتة خلصت عند المرحلة ${stageNo} من ${order.length}");
    expect(route).toContain('status: "paused_approval"');
    expect(route).toContain("stoppedAtStage");
  });

  it("والضغطة اللي بعدها بتستأنف الرن الموقوف مش تفتح واحد جديد", () => {
    expect(route).toContain("resumeRunId");
    expect(route).toContain("resumePoint(order, stageRows)");
    expect(route).toContain("if (index < point.startIndex) continue;");
    // المرحلة اللي كانت موقوفة ليها صف بالفعل — الإدخال التاني بيكسر unique(run_id, stage_no).
    expect(route).toContain('.eq("id", existingId).select("id")');
    // ومخرجات المراحل اللي خلصت بترجع كمدخلات، مش قايمة فاضية.
    expect(route).toContain('from("stage_outputs").select("run_stage_id,body,missing")');
  });

  it("وبيقول كام مرحلة قبل ما يبدأ", () => {
    expect(route).toContain("stagesPlanned: order.length");
  });

  it("وعدّاد الاستهلاك بيتحرك مع السلسلة، مش واقف على رقم أول مرحلة", () => {
    expect(route).toContain("limit.used += Math.max(1");
    expect(route).toContain("limit.exhausted = limit.used >= limit.limit");
  });
});
