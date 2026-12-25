import { describe, expect, it } from "vitest";
import { LAYERS, buildLayerPrompt, layerIndex, missingPrerequisites } from "./pipeline";

describe("LAYERS", () => {
  it("is six layers in the owner's order", () => {
    expect(LAYERS.map((l) => l.key)).toEqual([
      "market_research",
      "brand_strategy",
      "positioning_messaging",
      "communication_strategy",
      "content_strategy",
      "creative_strategy",
    ]);
  });
});

describe("missingPrerequisites", () => {
  it("lets the first layer start with nothing", () => {
    expect(missingPrerequisites("market_research", [])).toEqual([]);
  });

  it("refuses the fourth layer before the third exists", () => {
    expect(missingPrerequisites("communication_strategy", ["market_research", "brand_strategy"])).toEqual(["positioning_messaging"]);
  });

  it("accepts a layer once everything above it is done", () => {
    expect(missingPrerequisites("positioning_messaging", ["market_research", "brand_strategy"])).toEqual([]);
  });
});

describe("buildLayerPrompt", () => {
  it("carries the earlier layers and not the later ones", () => {
    const p = buildLayerPrompt("brand_strategy", [
      { layer: "market_research", text: "الجمهور: نساء ٢٥–٤٥" },
      { layer: "creative_strategy", text: "أنجلز لاحق" },
    ], [{ field: "company.brand_name", value: "XTStores" }], "ساعة T Ultra");
    expect(p.prompt).toContain("الجمهور: نساء ٢٥–٤٥");
    expect(p.prompt).not.toContain("أنجلز لاحق");
    expect(p.prompt).toContain("XTStores");
  });

  it("says plainly that the first layer has nothing before it", () => {
    expect(buildLayerPrompt("market_research", [], [], "x").prompt).toContain("دي أول طبقة");
  });
});

describe("layerIndex", () => {
  it("orders the layers", () => {
    expect(layerIndex("market_research")).toBe(0);
    expect(layerIndex("creative_strategy")).toBe(5);
  });
});
