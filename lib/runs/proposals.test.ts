import { describe, expect, it } from "vitest";
import { proposalsFromOutput } from "./proposals";

const valid = ["company.brand_name", "strategy.values", "messaging.voice_guardrails"];

describe("an agent's updates become pending proposals", () => {
  it("keeps a sourced FACT and a stated INFERENCE", () => {
    const plan = proposalsFromOutput(
      {
        brand_brain_updates: [
          { field: "company.brand_name", value: "XT Stores", tag: "FACT", source: "ذاكرة المتجر 2026-11-28" },
          { field: "strategy.values", value: ["الصدق"], tag: "INFERENCE", source: "مبني على كريتيفات 2026-11-20" },
        ],
      },
      { agentKey: "agent_24", validFields: valid },
    );
    expect(plan.rows).toHaveLength(2);
    expect(plan.dropped).toHaveLength(0);
    expect(plan.rows[0]!).toMatchObject({ field: "company.brand_name", tag: "FACT", proposed_by: "agent_24" });
    expect(plan.rows[1]!.rationale).toContain("كريتيفات");
  });

  it("drops a field the catalogue does not define, and says why", () => {
    const plan = proposalsFromOutput(
      { brand_brain_updates: [{ field: "content.video_scripts", value: [], tag: "FACT", source: "s" }] },
      { agentKey: "agent_25", validFields: valid },
    );
    expect(plan.rows).toHaveLength(0);
    expect(plan.dropped[0]!).toEqual({ field: "content.video_scripts", reason: "unknown_field" });
  });

  it("drops a FACT with no source and an INFERENCE with no basis", () => {
    const plan = proposalsFromOutput(
      {
        brand_brain_updates: [
          { field: "company.brand_name", value: "X", tag: "FACT" },
          { field: "strategy.values", value: ["y"], tag: "INFERENCE" },
        ],
      },
      { agentKey: "agent_24", validFields: valid },
    );
    expect(plan.rows).toHaveLength(0);
    expect(plan.dropped.map((d) => d.reason).sort()).toEqual(["fact_without_source", "inference_without_basis"]);
  });

  it("keeps one proposal per field, so two answers never wait for one question", () => {
    const plan = proposalsFromOutput(
      {
        brand_brain_updates: [
          { field: "company.brand_name", value: "A", tag: "FACT", source: "s1" },
          { field: "company.brand_name", value: "B", tag: "FACT", source: "s2" },
        ],
      },
      { agentKey: "agent_24", validFields: valid },
    );
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]!.value).toBe("A");
    expect(plan.dropped[0]!.reason).toBe("duplicate_field");
  });

  it("drops an update with no field at all instead of writing a blank one", () => {
    const plan = proposalsFromOutput(
      { brand_brain_updates: [{ field: "  ", value: 1, tag: "FACT", source: "s" }] },
      { agentKey: "agent_24", validFields: valid },
    );
    expect(plan.rows).toHaveLength(0);
    expect(plan.dropped[0]!.reason).toBe("update_without_field");
  });

  it("proposes nothing when the agent proposed nothing", () => {
    const plan = proposalsFromOutput({ brand_brain_updates: [] }, { agentKey: "agent_8", validFields: valid });
    expect(plan.rows).toEqual([]);
    expect(plan.dropped).toEqual([]);
  });
});
