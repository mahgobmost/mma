// The single boundary where the platform would call a model.
//
// There is no mock behind this: with no key configured the call fails loudly with
// `no_model_key`, because a fake answer that looks like real agent output is worse
// than an error. Tests use an explicitly named `stub` provider and nothing else.

export type ModelRequest = {
  system: string;
  prompt: string;
  maxTokens?: number;
};

export type ModelResult = {
  text: string;
  tokensIn: number;
  tokensOut: number;
  provider: string;
};

export interface ModelProvider {
  readonly key: string;
  generate(req: ModelRequest): Promise<ModelResult>;
}

/**
 * The provider's own words on a failure, trimmed for an error message.
 *
 * A status alone cost a debugging round: Google answered `404` and the reason — the model
 * is closed to new users, and another one is named — was thrown away with the body. The
 * body is what the model vendor says, so it belongs in the error the run records.
 */
async function shortBody(res: Response): Promise<string> {
  try {
    const text = (await res.text()).replace(/\s+/g, " ").trim();
    return text.slice(0, 300);
  } catch {
    return "";
  }
}

export class NoModelKeyError extends Error {
  readonly code = "no_model_key";
  constructor() {
    super("no_model_key: مفيش مفتاح موديل متسجل — التشغيل الحقيقي للوكلاء متوقف لحد ما المفتاح يتضاف في الإعدادات.");
    this.name = "NoModelKeyError";
  }
}

export function isModelConfigured(
  env: Record<string, string | undefined> = process.env,
  cloudflareAi?: CloudflareAiBinding,
): boolean {
  return Boolean(
    cloudflareAi ||
      (env.GROQ_API_KEY && env.GROQ_API_KEY.trim()) ||
      (env.ANTHROPIC_API_KEY && env.ANTHROPIC_API_KEY.trim()),
  );
}

/** The Workers AI binding as the runtime exposes it. No key, no account id, no card. */
export type CloudflareAiBinding = {
  run: (model: string, inputs: unknown) => Promise<unknown>;
};

class MissingKeyProvider implements ModelProvider {
  readonly key = "none";
  async generate(): Promise<ModelResult> {
    throw new NoModelKeyError();
  }
}

/**
 * Real Claude call. Server-side only: the key never reaches the browser bundle.
 * This path is not exercised until a key exists, so it is the one place in the
 * build that is written but unproven — it must be smoke-tested the day a key lands.
 */
class ClaudeProvider implements ModelProvider {
  readonly key = "claude";
  constructor(private readonly apiKey: string) {}

  async generate(req: ModelRequest): Promise<ModelResult> {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-5",
        max_tokens: req.maxTokens ?? 2048,
        system: req.system,
        messages: [{ role: "user", content: req.prompt }],
      }),
    });
    if (!res.ok) throw new Error(`model_request_failed:${res.status}:${await shortBody(res)}`);
    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = (data.content ?? [])
      .filter((part) => part.type === "text" && part.text)
      .map((part) => part.text as string)
      .join("\n");
    return {
      text,
      tokensIn: data.usage?.input_tokens ?? 0,
      tokensOut: data.usage?.output_tokens ?? 0,
      provider: this.key,
    };
  }
}

/**
 * Any OpenAI-compatible endpoint (Groq, OpenRouter, a local gateway). The base URL
 * is configuration, not code, so switching provider never touches a call site.
 */
export class OpenAICompatProvider implements ModelProvider {
  readonly key: string;
  private readonly baseUrl: string;
  private readonly model: string;
  constructor(private readonly apiKey: string, opts: { key: string; baseUrl: string; model: string }) {
    this.key = opts.key;
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "");
    this.model = opts.model;
  }

  async generate(req: ModelRequest): Promise<ModelResult> {
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model: this.model,
        max_tokens: req.maxTokens ?? 2048,
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`model_request_failed:${res.status}:${await shortBody(res)}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content ?? "";
    return {
      text,
      tokensIn: data.usage?.prompt_tokens ?? 0,
      tokensOut: data.usage?.completion_tokens ?? 0,
      provider: this.key,
    };
  }
}

/**
 * Cloudflare Workers AI, through the Worker's own binding. This is the first provider
 * that needs no key and no card: the platform the app already runs on supplies it.
 * The model is configuration (`CLOUDFLARE_AI_MODEL`), never hard-coded.
 */
export class CloudflareAiProvider implements ModelProvider {
  readonly key = "cloudflare_ai";
  private readonly model: string;
  constructor(private readonly binding: CloudflareAiBinding, model: string) {
    this.model = model;
  }

  async generate(req: ModelRequest): Promise<ModelResult> {
    const out = (await this.binding.run(this.model, {
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.prompt },
      ],
      max_tokens: req.maxTokens ?? 2048,
    })) as {
      response?: string;
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
      errors?: unknown;
    };
    // Chat-style models answer in `response`; OpenAI-shaped ones answer in choices[0].
    const text = typeof out?.response === "string" ? out.response : out?.choices?.[0]?.message?.content;
    if (typeof text !== "string" || text.trim() === "") {
      const shape = out && typeof out === "object" ? Object.keys(out).join(",") : typeof out;
      throw new Error(`model_request_failed:empty_response:keys=${shape}`);
    }
    return {
      text,
      tokensIn: out.usage?.prompt_tokens ?? 0,
      tokensOut: out.usage?.completion_tokens ?? 0,
      provider: this.key,
    };
  }
}

/**
 * The provider, chosen in this order and nowhere else:
 *
 *   1. an explicit key in the environment (Groq, then Claude) — a key someone put there on
 *      purpose is a decision, and it has to win over the binding the platform injects;
 *   2. the Workers AI binding, which is the free default;
 *   3. no provider at all, which fails loudly.
 *
 * The binding used to come first, and that made an added key do nothing in production: the
 * binding is always present there, so the key was never reached. Adding a key is meant to be
 * one variable, so the order is part of the contract and is tested.
 */
export function createProvider(
  env: Record<string, string | undefined> = process.env,
  cloudflareAi?: CloudflareAiBinding,
  /** Overrides the configured model for this one provider — the router's way in. */
  model?: string,
): ModelProvider {
  // Any OpenAI-compatible provider works through the same three variables: Groq, OpenRouter,
  // Gemini's compatibility endpoint, Cerebras, Mistral. The generic names are read first so a
  // Gemini key does not have to be called GROQ_API_KEY to be used, and the older names keep
  // working so an existing deployment does not go dark on a rename.
  const compatKey = env.AI_API_KEY?.trim() || env.GROQ_API_KEY?.trim();
  if (compatKey) {
    const named = env.AI_API_KEY?.trim() ? "openai_compatible" : "groq";
    return new OpenAICompatProvider(compatKey, {
      key: named,
      baseUrl: env.AI_BASE_URL?.trim() || env.GROQ_BASE_URL?.trim() || "https://api.groq.com/openai/v1",
      model: model?.trim() || env.AI_MODEL?.trim() || env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    });
  }
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (key) return new ClaudeProvider(key);
  if (cloudflareAi) {
    return new CloudflareAiProvider(cloudflareAi, env.CLOUDFLARE_AI_MODEL?.trim() || "@cf/meta/llama-3.3-70b-instruct-fp8-fast");
  }
  return new MissingKeyProvider();
}
