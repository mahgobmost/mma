// الحارس: لما التشغيل يقف، الشاشة تقول السبب والمرحلة ورقم التشغيل — مش «بدأ».
import { describe, expect, it } from "vitest";
import { stopLine } from "./stop-line";

describe("stopLine", () => {
  it("names the stage, the plan size and the run id from the server's answer", () => {
    const line = stopLine({ message: "المرحلة مش مقبولة", runId: "run-9f2", stoppedAtStage: 5, stagesPlanned: 20 });
    expect(line).toContain("المرحلة مش مقبولة");
    expect(line).toContain("المرحلة 5 من 20");
    expect(line).toContain("run-9f2");
  });

  it("still gives a sentence when the server sent no message", () => {
    expect(stopLine({}).trim()).not.toBe("");
  });

  it("never invents a run id or a stage that the answer did not carry", () => {
    const line = stopLine({ message: "الكوتة خلصت" });
    expect(line).not.toContain("رقم التشغيل");
    expect(line).not.toContain("وقف عند المرحلة");
  });

  it("counts the stages that finished when the answer says so", () => {
    expect(stopLine({ message: "وقفت", stagesDone: 5 })).toContain("خلّص 5 مرحلة");
  });
});
