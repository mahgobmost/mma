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

export class NoModelKeyError extends Error {
  readonly code = "no_model_key";
  constructor() {
    super("no_model_key: مفيش مفتاح موديل متسجل — التشغيل الحقيقي للوكلاء متوقف لحد ما المفتاح يتضاف في الإعدادات.");
    this.name = "NoModelKeyError";
  }
}

export function isModelConfigured(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(
    (env.GROQ_API_KEY && env.GROQ_API_KEY.trim()) || (env.ANTHROPIC_API_KEY && env.ANTHROPIC_API_KEY.trim()),
  );
}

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
    if (!res.ok) throw new Error(`model_request_failed:${res.status}`);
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
    if (!res.ok) throw new Error(`model_request_failed:${res.status}`);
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

export function createProvider(env: Record<string, string | undefined> = process.env): ModelProvider {
  const groq = env.GROQ_API_KEY?.trim();
  if (groq) {
    return new OpenAICompatProvider(groq, {
      key: "groq",
      baseUrl: env.GROQ_BASE_URL?.trim() || "https://api.groq.com/openai/v1",
      model: env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    });
  }
  const key = env.ANTHROPIC_API_KEY?.trim();
  return key ? new ClaudeProvider(key) : new MissingKeyProvider();
}
