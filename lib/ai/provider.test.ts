import { describe, expect, it } from "vitest";
import { createProvider, isModelConfigured, NoModelKeyError, type ModelProvider } from "./provider";

describe("model boundary", () => {
  it("reports the model as unconfigured when there is no key", () => {
    expect(isModelConfigured({})).toBe(false);
    expect(isModelConfigured({ ANTHROPIC_API_KEY: "   " })).toBe(false);
    expect(isModelConfigured({ ANTHROPIC_API_KEY: "sk-test" })).toBe(true);
  });

  it("fails loudly instead of returning fake agent output", async () => {
    const provider = createProvider({});
    expect(provider.key).toBe("none");
    await expect(provider.generate({ system: "s", prompt: "p" })).rejects.toBeInstanceOf(NoModelKeyError);
    await expect(provider.generate({ system: "s", prompt: "p" })).rejects.toMatchObject({ code: "no_model_key" });
  });

  it("picks the real provider once a key exists", () => {
    const provider = createProvider({ ANTHROPIC_API_KEY: "sk-test" });
    expect(provider.key).toBe("claude");
  });

  it("uses the OpenAI-compatible provider when a Groq key is present", () => {
    expect(isModelConfigured({ GROQ_API_KEY: "gsk-test" })).toBe(true);
    expect(createProvider({ GROQ_API_KEY: "gsk-test" }).key).toBe("groq");
  });

  it("keeps the Groq base URL and model in configuration, not in code", () => {
    const provider = createProvider({ GROQ_API_KEY: "gsk-test", GROQ_BASE_URL: "https://example.test/v1/", GROQ_MODEL: "x/y" });
    expect(provider.key).toBe("groq");
    expect((provider as unknown as { baseUrl: string }).baseUrl).toBe("https://example.test/v1");
    expect((provider as unknown as { model: string }).model).toBe("x/y");
  });
});

describe("explicit stub", () => {
  // A stub is only ever declared here, by name, so no caller can mistake it for
  // the real boundary. Production code has no stub path.
  const stub: ModelProvider = {
    key: "stub",
    async generate() {
      return { text: "stub-output", tokensIn: 1, tokensOut: 1, provider: "stub" };
    },
  };

  it("is named stub and satisfies the provider interface", async () => {
    const result = await stub.generate({ system: "s", prompt: "p" });
    expect(stub.key).toBe("stub");
    expect(result.provider).toBe("stub");
    expect(result.text).toBe("stub-output");
  });
});
