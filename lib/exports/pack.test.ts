import { describe, expect, it } from "vitest";
import { buildExport, serialise } from "./pack";

const brain = [
  { section_key: "company", field_key: "brand_name", item_key: "default", value: "T Ultra", tag: "FACT", source: "العميل" },
  { section_key: "audience", field_key: "segments", item_key: "default", value: ["أ"], tag: "FACT", source: null },
  { section_key: "company", field_key: "legal_name", item_key: "default", value: null, tag: "MISSING", source: null },
];

describe("the document", () => {
  const doc = buildExport({
    projectId: "p1",
    generatedAt: new Date("2026-12-26T03:00:00Z"),
    brain,
    stages: [
      { stage_no: 2, agent_key: "agent_9", status: "done", score: 8 },
      { stage_no: 1, agent_key: "agent_8", status: "flagged", score: 6 },
    ],
    outputs: [
      { run_stage_id: "s1", body: "بحث", missing: ["حجم السوق"] },
      { run_stage_id: "s2", body: null, missing: null },
    ],
    stageIdByRunStageId: { s1: 1, s2: 2 },
  });

  it("names itself and when it was made", () => {
    expect(doc.format).toBe("brandmind.export");
    expect(doc.version).toBe(1);
    expect(doc.generated_at).toBe("2026-12-26T03:00:00.000Z");
    expect(doc.project_id).toBe("p1");
  });

  it("sorts the brain by field so two exports of the same rows match", () => {
    expect(doc.brand_brain.map((row) => row.field)).toEqual(["audience.segments", "company.brand_name", "company.legal_name"]);
  });

  it("keeps a missing field as missing with its tag, instead of dropping it", () => {
    const missing = doc.brand_brain.find((row) => row.field === "company.legal_name");
    expect(missing?.tag).toBe("MISSING");
    expect(missing?.value).toBeNull();
  });

  it("sorts stages by number and attaches each output to its stage", () => {
    expect(doc.stages.map((stage) => stage.stage_no)).toEqual([1, 2]);
    expect(doc.stages[0]!.body).toBe("بحث");
    expect(doc.stages[0]!.missing).toEqual(["حجم السوق"]);
    expect(doc.stages[1]!.body).toBeNull();
    expect(doc.stages[1]!.missing).toEqual([]);
  });

  it("counts what it actually has", () => {
    expect(doc.counts).toEqual({ brain_fields: 3, stages: 2, with_output: 1 });
  });

  it("is stable when serialised twice", () => {
    expect(serialise(doc)).toBe(serialise(buildExport({
      projectId: "p1",
      generatedAt: new Date("2026-12-26T03:00:00Z"),
      brain, stages: [
        { stage_no: 2, agent_key: "agent_9", status: "done", score: 8 },
        { stage_no: 1, agent_key: "agent_8", status: "flagged", score: 6 },
      ],
      outputs: [
        { run_stage_id: "s1", body: "بحث", missing: ["حجم السوق"] },
        { run_stage_id: "s2", body: null, missing: null },
      ],
      stageIdByRunStageId: { s1: 1, s2: 2 },
    })));
  });
});
