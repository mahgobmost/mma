// What one call cost, in dollars, from the tokens it used and the model that answered.
//
// `runs.cost_usd` read 0.0000 on every run while the tokens were recorded beside it: the column existed, the
// measurement existed, and nothing multiplied them. The arithmetic lives here, once, so a second spender
// cannot invent a second price list.
//
// The prices are the vendors' published list prices per million tokens, and they are a number somebody has
// to keep true — a price that moves makes the cost wrong, not the code. A model with no price entry answers
// `null`, never 0: «we do not know what this cost» is a fact, and 0 is a lie that adds up.
export type ModelPrice = {
  /** Dollars per million input tokens. */
  inPerMillion: number;
  /** Dollars per million output tokens. */
  outPerMillion: number;
  /** Where the number comes from, so the next reader can check it. */
  source: string;
};

export const MODEL_PRICES: Record<string, ModelPrice> = {
  claude: { inPerMillion: 3, outPerMillion: 15, source: "Anthropic list price, Sonnet tier" },
  gemini_compat: { inPerMillion: 0.3, outPerMillion: 2.5, source: "Google list price, Flash tier" },
  groq: { inPerMillion: 0, outPerMillion: 0, source: "Groq free tier — a real zero, not an unknown" },
  cloudflare_ai: { inPerMillion: 0, outPerMillion: 0, source: "Workers AI free allowance" },
};

/** The price of one model, by the key the provider reports. */
export function priceOf(model: string | null | undefined): ModelPrice | null {
  if (!model) return null;
  return MODEL_PRICES[model.trim()] ?? null;
}

/**
 * The cost of one call. `null` when the model is unknown or the tokens are unknown — an unknown amount is
 * not a free call, and a total that treats it as zero is a total nobody can trust.
 */
export function costUsd(input: { model: string | null | undefined; tokensIn: number | null | undefined; tokensOut: number | null | undefined }): number | null {
  const price = priceOf(input.model);
  if (!price) return null;
  if (input.tokensIn === null || input.tokensIn === undefined) return null;
  if (input.tokensOut === null || input.tokensOut === undefined) return null;
  const inTokens = Number.isFinite(input.tokensIn) && input.tokensIn > 0 ? input.tokensIn : 0;
  const outTokens = Number.isFinite(input.tokensOut) && input.tokensOut > 0 ? input.tokensOut : 0;
  const usd = (inTokens / 1_000_000) * price.inPerMillion + (outTokens / 1_000_000) * price.outPerMillion;
  // Four decimals is the column's own precision (`runs.cost_usd numeric(10,4)`); rounding here keeps the
  // total and the row saying the same thing.
  return Math.round(usd * 10_000) / 10_000;
}
