import { describe, expect, it } from "vitest";
import { ChainProvider, isRetryableModelError, type ModelProvider } from "./provider";

const ok = (key: string): ModelProvider => ({ key, generate: async () => ({ text: "تمام", tokensIn: 1, tokensOut: 1, provider: key }) });
const quota = (key: string): ModelProvider => ({ key, generate: async () => { throw new Error("model_request_failed:429:quota"); } });
const broken = (key: string): ModelProvider => ({ key, generate: async () => { throw new Error("model_request_failed:400:bad request"); } });

describe("isRetryableModelError", () => {
  it("treats quota and rate limits as retryable and a bad request as final", () => {
    expect(isRetryableModelError(new Error("429 quota"))).toBe(true);
    expect(isRetryableModelError(new Error("overloaded"))).toBe(true);
    expect(isRetryableModelError(new Error("400 bad request"))).toBe(false);
  });
});

describe("ChainProvider", () => {
  it("falls through to the next provider when the first is out of quota", async () => {
    const chain = new ChainProvider([quota("gemini_compat"), ok("groq")], [0]);
    expect((await chain.generate({ system: "s", prompt: "p" })).provider).toBe("groq");
  });

  it("stops at the first provider that answers", async () => {
    const chain = new ChainProvider([ok("gemini_compat"), ok("groq")], [0]);
    expect((await chain.generate({ system: "s", prompt: "p" })).provider).toBe("gemini_compat");
  });

  it("does not hide a real error behind the next provider", async () => {
    const chain = new ChainProvider([broken("gemini_compat"), ok("groq")], [0]);
    await expect(chain.generate({ system: "s", prompt: "p" })).rejects.toThrow(/400/);
  });

  it("names every provider when all of them are exhausted", async () => {
    const chain = new ChainProvider([quota("a"), quota("b")], [0]);
    await expect(chain.generate({ system: "s", prompt: "p" })).rejects.toThrow(/all_providers_exhausted/);
  });
});
