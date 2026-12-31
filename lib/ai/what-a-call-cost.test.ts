// A cost that reads 0.0000 on every run is not a measurement, and an unknown price is not a free call.
import { describe, expect, it } from "vitest";
import { MODEL_PRICES, costUsd, priceOf } from "./prices";

describe("what one call cost", () => {
  it("multiplies the tokens by the model's own price", () => {
    // A million in and a million out at the Claude list price is 3 + 15.
    expect(costUsd({ model: "claude", tokensIn: 1_000_000, tokensOut: 1_000_000 })).toBe(18);
    expect(costUsd({ model: "claude", tokensIn: 1_000, tokensOut: 500 })).toBeCloseTo(0.0105, 4);
  });

  it("keeps a real zero, and refuses to invent one", () => {
    // The free tiers cost nothing and that is a fact; an unknown model costs nothing because nobody knows.
    expect(costUsd({ model: "cloudflare_ai", tokensIn: 10_000, tokensOut: 10_000 })).toBe(0);
    expect(costUsd({ model: "some-model-nobody-priced", tokensIn: 10_000, tokensOut: 10_000 })).toBeNull();
    expect(priceOf(null)).toBeNull();
  });

  it("answers null when the tokens are unknown, never zero", () => {
    expect(costUsd({ model: "claude", tokensIn: null, tokensOut: 10 })).toBeNull();
    expect(costUsd({ model: "claude", tokensIn: 10, tokensOut: undefined })).toBeNull();
  });

  it("names where every price came from, so the number can be checked", () => {
    for (const [model, price] of Object.entries(MODEL_PRICES)) {
      expect(price.source.trim().length, model).toBeGreaterThan(10);
    }
  });
});
