import { describe, expect, it } from "vitest";
import { modelFor } from "./router";

describe("which model does which job", () => {
  const env = { AI_MODEL: "base-model", AI_MODEL_DEEP: "deep-model", AI_MODEL_CHEAP: "cheap-model" };

  it("sends the judge to the deep model", () => {
    expect(modelFor("judge", env)).toBe("deep-model");
  });

  it("sends repair and analysis to the cheap model", () => {
    expect(modelFor("repair", env)).toBe("cheap-model");
    expect(modelFor("analysis", env)).toBe("cheap-model");
  });

  it("leaves copy on the configured model", () => {
    expect(modelFor("copy", env)).toBe("base-model");
  });

  it("falls back to the single model when nothing is split", () => {
    expect(modelFor("judge", { AI_MODEL: "only-one" })).toBe("only-one");
    expect(modelFor("repair", { AI_MODEL: "only-one" })).toBe("only-one");
  });
});
