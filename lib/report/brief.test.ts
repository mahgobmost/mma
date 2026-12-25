// The brief is an assembly, never a writer: every line it prints came out of a stage.
import { describe, expect, it } from "vitest";
import { briefGaps, buildBrief } from "./brief";

const stages = [
  { stage_no: 12, agent_key: "agent_11", status: "done", body: "الرسالة الأساسية: الساعة بتعيش معاك", recommendations: [] },
  { stage_no: 9, agent_key: "agent_14", status: "flagged", body: null, recommendations: ["H-01 ← «بتقطع؟» ← سؤال ← بيسمّي المشكلة", "أنجل البطارية ← ريلز ← ٣٠ ثانية"] },
  { stage_no: 17, agent_key: "agent_15", status: "done", body: null, recommendations: ["هوك ← جسم ← دليل ← طلب"] },
];

describe("the assembled brief", () => {
  it("reads in campaign order, not stage order", () => {
    const titles = buildBrief(stages).map((s) => s.title);
    expect(titles[0]).toBe("العرض");
    expect(titles.indexOf("الأنجلز والهوكات")).toBeLessThan(titles.indexOf("الكوبي"));
  });

  it("prints a stage's own lines and names the stage it came from", () => {
    const angles = buildBrief(stages).find((s) => s.agent_key === "agent_14")!;
    expect(angles.lines[0]).toContain("H-01");
    expect(angles.stage_no).toBe(9);
    expect(angles.status).toBe("flagged");
  });

  it("falls back to the stage's summary when it wrote no rows", () => {
    const message = buildBrief(stages).find((s) => s.agent_key === "agent_11")!;
    expect(message.lines.join(" ")).toContain("الساعة بتعيش معاك");
  });

  it("lists what is missing instead of filling it in", () => {
    const sections = buildBrief(stages);
    const gaps = briefGaps(sections);
    expect(gaps).toContain("العرض");
    expect(sections.find((s) => s.title === "العرض")!.lines).toEqual([]);
  });
});
