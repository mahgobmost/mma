import { describe, expect, it } from "vitest";
import { issueSpendPermit } from "./spend";
import { ChainProvider, createProvider, isModelConfigured, isProviderRejection, NoModelKeyError, providerCandidates, type ModelProvider } from "./provider";

// Every model call needs the gate's permit, exactly as production does. Asking the real gate keeps the
// tests honest: a provider that would run without one fails here first.
function permit() {
  const gate = issueSpendPermit({ requestsToday: 0 });
  if (!gate.ok) throw new Error("the gate refused a call with a clear counter");
  return gate.permit;
}


describe("model boundary", () => {
  it("reports the model as unconfigured when there is no key", () => {
    expect(isModelConfigured({})).toBe(false);
    expect(isModelConfigured({ ANTHROPIC_API_KEY: "   " })).toBe(false);
    expect(isModelConfigured({ ANTHROPIC_API_KEY: "sk-test" })).toBe(true);
  });

  it("fails loudly instead of returning fake agent output", async () => {
    const provider = createProvider({});
    expect(provider.key).toBe("none");
    await expect(provider.generate({ system: "s", prompt: "p" }, permit())).rejects.toBeInstanceOf(NoModelKeyError);
    await expect(provider.generate({ system: "s", prompt: "p" }, permit())).rejects.toMatchObject({ code: "no_model_key" });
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
    const out = await provider.generate({ system: "s", prompt: "p" }, permit());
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
    await expect(createProvider({}, binding).generate({ system: "s", prompt: "p" }, permit())).rejects.toThrow("model_request_failed");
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
    const result = await stub.generate({ system: "s", prompt: "p" }, permit());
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
    await expect(provider.generate({ system: "s", prompt: "p" }, permit())).rejects.toThrow(/no_model_key/);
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

// An invalid key on one provider used to abort the whole call: the chain threw the 401 before it
// tried the provider behind it. That is how a rate-limited Gemini plus a dead Anthropic key turned
// into failed stages while the same run answered every other call.
describe("a provider that refuses its key", () => {
  const rejecting = (key: string, message: string): ModelProvider => ({
    key,
    async generate() {
      throw new Error(message);
    },
  });
  const answering = (key: string, text: string): ModelProvider => ({
    key,
    async generate() {
      return { text, tokensIn: 1, tokensOut: 2, provider: key };
    },
  });

  it("recognises a key the provider will not accept", () => {
    expect(isProviderRejection(new Error('model_request_failed:401:{"error":{"message":"Invalid API Key","type":"invalid_request_error","code":"invalid_api_key"}}'))).toBe(true);
    expect(isProviderRejection(new Error("model_request_failed:404:model not found"))).toBe(true);
    expect(isProviderRejection(new Error("model_request_failed:429:rate limit"))).toBe(false);
  });

  it("moves to the next provider instead of failing the call", async () => {
    const chain = new ChainProvider([rejecting("gemini", "model_request_failed:401:Invalid API Key"), answering("groq", "ok")]);
    const out = await chain.generate({ system: "s", prompt: "p" }, permit());
    expect(out.text).toBe("ok");
    expect(out.provider).toBe("groq");
  });

  it("names every provider it tried when they all refuse", async () => {
    const chain = new ChainProvider([rejecting("gemini", "model_request_failed:401:Invalid API Key"), rejecting("claude", "model_request_failed:401:unauthorized")]);
    await expect(chain.generate({ system: "s", prompt: "p" }, permit())).rejects.toThrow(/all_providers_exhausted[\s\S]*gemini[\s\S]*claude/);
  });

  it("still throws at once on a request the caller got wrong", async () => {
    const chain = new ChainProvider([rejecting("gemini", "model_request_failed:400:bad request"), answering("groq", "ok")]);
    await expect(chain.generate({ system: "s", prompt: "p" }, permit())).rejects.toThrow(/400/);
  });

  it("puts the provider named in the setting first", () => {
    const env = { AI_API_KEY: "g", GROQ_API_KEY: "q", ANTHROPIC_API_KEY: "a" };
    expect(createProvider(env).key).toBe("openai_compatible");
    expect(createProvider(env, undefined, undefined, "groq").key).toBe("groq");
    expect(createProvider(env, undefined, undefined, "claude").key).toBe("claude");
    expect(createProvider(env, undefined, undefined, "not_a_provider").key).toBe("openai_compatible");
  });
});

// The check endpoint asks each provider on its own, so the list it walks has to be the same list
// the chain is built from, in the same order, with each provider named.
describe("every configured provider, listed on its own", () => {
  const binding = {
    async run() {
      return { response: "ok" };
    },
  };

  it("lists one provider per configured key, in the chain's order", () => {
    const list = providerCandidates({ AI_API_KEY: "g", GROQ_API_KEY: "q" }, binding);
    expect(list.map((p) => p.key)).toEqual(["openai_compatible", "groq", "cloudflare_ai"]);
  });

  it("lists only what is configured", () => {
    expect(providerCandidates({}).map((p) => p.key)).toEqual([]);
    expect(providerCandidates({ GROQ_API_KEY: "q" }).map((p) => p.key)).toEqual(["groq"]);
    expect(providerCandidates({}, binding).map((p) => p.key)).toEqual(["cloudflare_ai"]);
  });

  it("ignores a key that is only whitespace", () => {
    expect(providerCandidates({ AI_API_KEY: "   ", GROQ_API_KEY: "q" }).map((p) => p.key)).toEqual(["groq"]);
  });
});

// The judge has to answer the same work the same way twice, so the request carries temperature 0.
// The writer's request carries none, and a provider that is given none must not send one.
describe("temperature travels only where it is asked for", () => {
  const seen: Array<Record<string, unknown>> = [];
  const realFetch = globalThis.fetch;
  const capture = () => {
    globalThis.fetch = (async (_url: string, init?: { body?: string }) => {
      seen.push(JSON.parse(init?.body ?? "{}") as Record<string, unknown>);
      return new Response(JSON.stringify({ choices: [{ message: { content: "تم" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } }), { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
  };

  it("sends temperature 0 when the call asks for it", async () => {
    capture();
    try {
      const provider = createProvider({ GROQ_API_KEY: "k" });
      await provider.generate({ system: "s", prompt: "p", temperature: 0 }, permit());
      expect(seen[0]?.temperature).toBe(0);
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("sends no temperature when the call does not ask for one", async () => {
    seen.length = 0;
    capture();
    try {
      const provider = createProvider({ GROQ_API_KEY: "k" });
      await provider.generate({ system: "s", prompt: "p" }, permit());
      expect("temperature" in (seen[0] ?? {})).toBe(false);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
