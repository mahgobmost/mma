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

  it("uses the Workers AI binding when the runtime supplies one, with no key at all", async () => {
    const calls: Array<{ model: string; inputs: unknown }> = [];
    const binding = {
      async run(model: string, inputs: unknown) {
        calls.push({ model, inputs });
        return { response: "ok", usage: { prompt_tokens: 5, completion_tokens: 7 } };
      },
    };
    expect(isModelConfigured({}, binding)).toBe(true);
    const provider = createProvider({}, binding);
    expect(provider.key).toBe("cloudflare_ai");
    const out = await provider.generate({ system: "s", prompt: "p" });
    expect(out).toMatchObject({ text: "ok", tokensIn: 5, tokensOut: 7, provider: "cloudflare_ai" });
    expect(calls[0]?.model).toBe("@cf/meta/llama-3.3-70b-instruct-fp8-fast");
    expect(calls[0]?.inputs).toMatchObject({ messages: [{ role: "system" }, { role: "user" }] });
  });

  it("keeps the Workers AI model in configuration", () => {
    const binding = { async run() { return { response: "x" }; } };
    const provider = createProvider({ CLOUDFLARE_AI_MODEL: "@cf/test/model" }, binding);
    expect((provider as unknown as { model: string }).model).toBe("@cf/test/model");
  });

  it("fails loudly when the binding returns nothing usable", async () => {
    const binding = { async run() { return {}; } };
    await expect(createProvider({}, binding).generate({ system: "s", prompt: "p" })).rejects.toThrow("model_request_failed");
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

describe("an added key is the whole switch", () => {
  const binding = { run: async () => ({ response: "من الموديل" }) };

  it("takes Groq over the platform's Workers AI binding", () => {
    const provider = createProvider({ GROQ_API_KEY: "gsk-test" }, binding);
    expect(provider.key).toBe("groq");
  });

  it("still uses the binding when no key is set", () => {
    expect(createProvider({}, binding).key).toBe("cloudflare_ai");
  });

  it("takes Claude when that is the key present", () => {
    expect(createProvider({ ANTHROPIC_API_KEY: "sk-test" }, binding).key).toBe("claude");
  });

  it("fails loudly with nothing at all", async () => {
    const provider = createProvider({});
    expect(provider.key).toBe("none");
    await expect(provider.generate({ system: "s", prompt: "p" })).rejects.toThrow(/no_model_key/);
  });
});

describe("any OpenAI-compatible provider, one variable", () => {
  it("reads the generic names first, so a Gemini key is not called a Groq key", () => {
    const provider = createProvider({ AI_API_KEY: "g-key", AI_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai", AI_MODEL: "gemini-flash" });
    expect(provider.key).toBe("openai_compatible");
  });

  it("keeps the Groq names working, so a live deployment does not go dark", () => {
    const provider = createProvider({ GROQ_API_KEY: "gsk-test" });
    expect(provider.key).toBe("groq");
  });

  it("prefers the generic key when both are set", () => {
    const provider = createProvider({ AI_API_KEY: "a", GROQ_API_KEY: "b" });
    expect(provider.key).toBe("openai_compatible");
  });
});
