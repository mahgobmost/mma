import { describe, expect, it } from "vitest";
import { normalizeTag, proposalsFromOutput } from "./proposals";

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

  it("normalises the tag the model wrote instead of accepting a new one", () => {
    expect(normalizeTag(" fact ")).toBe("FACT");
    expect(normalizeTag("Inference")).toBe("INFERENCE");
    expect(normalizeTag("حقيقة")).toBe("FACT");
    expect(normalizeTag("استنتاج")).toBe("INFERENCE");
    expect(normalizeTag("افتراض")).toBe("ASSUMPTION");
    expect(normalizeTag("guess")).toBeNull();
    expect(normalizeTag(undefined)).toBeNull();
  });

  it("accepts an Arabic tag end to end and still refuses an unknown one", () => {
    const plan = proposalsFromOutput(
      {
        brand_brain_updates: [
          { field: "company.brand_name", value: "XT Stores", tag: "حقيقة", source: "ذاكرة المتجر 2026-11-28" },
          { field: "strategy.values", value: ["x"], tag: "guess", source: "s" },
        ],
      },
      { agentKey: "agent_24", validFields: valid },
    );
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]!.tag).toBe("FACT");
    expect(plan.dropped[0]!.reason).toBe("invalid_tag");
  });

  it("proposes nothing when the agent proposed nothing", () => {
    const plan = proposalsFromOutput({ brand_brain_updates: [] }, { agentKey: "agent_8", validFields: valid });
    expect(plan.rows).toEqual([]);
    expect(plan.dropped).toEqual([]);
  });
});

describe("noise gate: a proposal must add information", () => {
  const base = { agentKey: "agent_8", validFields: ["audience.persona", "audience.language"] };

  it("drops a proposal that only reformats the current value", () => {
    const currentValues = new Map<string, unknown>([["audience.language", "«بتقطع زي الزبدة» · «مش بتزحلق»"]]);
    const plan = proposalsFromOutput(
      { brand_brain_updates: [{ field: "audience.language", value: "بتقطع زي الزبدة · مش بتزحلق", tag: "FACT", source: "العميل" }] },
      { ...base, currentValues },
    );
    expect(plan.rows).toHaveLength(0);
    expect(plan.dropped[0]?.reason).toBe("same_value");
  });

  it("drops a proposal that removes details and adds nothing", () => {
    const currentValues = new Map<string, unknown>([["audience.persona", "ستات بيوت ٢٨-٤٥ في المدن، بيطبخوا كل يوم، بيشتروا من فيسبوك"]]);
    const plan = proposalsFromOutput(
      { brand_brain_updates: [{ field: "audience.persona", value: "ستات بيوت في المدن", tag: "FACT", source: "العميل" }] },
      { ...base, currentValues },
    );
    expect(plan.rows).toHaveLength(0);
    expect(plan.dropped[0]?.reason).toBe("poorer_than_current");
  });

  it("keeps a proposal that adds something, but never as FACT when it also drops something", () => {
    const currentValues = new Map<string, unknown>([["audience.persona", "ستات بيوت ٢٨-٤٥ في المدن"]]);
    const plan = proposalsFromOutput(
      { brand_brain_updates: [{ field: "audience.persona", value: "ستات بيوت في المدن والقرى، بيطبخوا كل يوم", tag: "FACT", source: "العميل" }] },
      { ...base, currentValues },
    );
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]?.tag).toBe("INFERENCE");
  });

  it("leaves a new field alone", () => {
    const currentValues = new Map<string, unknown>();
    const plan = proposalsFromOutput(
      { brand_brain_updates: [{ field: "audience.language", value: "بتقطع زي الزبدة", tag: "FACT", source: "العميل" }] },
      { ...base, currentValues },
    );
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]?.tag).toBe("FACT");
  });
});

describe("a source has to point at evidence, not at another field", () => {
  it("drops a proposal whose source is a field name", () => {
    const plan = proposalsFromOutput(
      { brand_brain_updates: [{ field: "audience.desires", value: "عايزة تشتري", tag: "FACT", source: "audience.persona" }] },
      { agentKey: "agent_8", validFields: ["audience.desires", "audience.persona"] },
    );
    expect(plan.rows).toHaveLength(0);
    expect(plan.dropped[0]?.reason).toBe("source_is_a_field_name");
  });

  it("keeps a proposal whose source is a page with a quote", () => {
    const plan = proposalsFromOutput(
      { brand_brain_updates: [{ field: "audience.desires", value: "عايزة تشتري", tag: "FACT", source: "https://xtstores.online — «الدفع عند الاستلام»" }] },
      { agentKey: "agent_8", validFields: ["audience.desires"] },
    );
    expect(plan.rows).toHaveLength(1);
  });
});

describe("stemToken", () => {
  it("reads the article as part of the same word", async () => {
    const { stemToken } = await import("./proposals");
    expect(stemToken("الساعة")).toBe("ساعة");
    expect(stemToken("وبطارية")).toBe("بطارية");
  });
  it("leaves a word with no prefix alone", async () => {
    const { stemToken } = await import("./proposals");
    expect(stemToken("زبدة")).toBe("زبدة");
  });
});
