// The single boundary where the platform would call a model.
//
// There is no mock behind this: with no key configured the call fails loudly with
// `no_model_key`, because a fake answer that looks like real agent output is worse
// than an error. Tests use an explicitly named `stub` provider and nothing else.

import { clampMaxTokens } from "./limits";
import { assertSpendPermit, type SpendPermit } from "./spend";
import { costUsd } from "./prices";

/** A model call that has not answered in this long is not going to answer in time. */
const MODEL_TIMEOUT_MS = 60_000;

export type ModelRequest = {
  system: string;
  prompt: string;
  maxTokens?: number;
  /**
   * How much the answer is allowed to vary. The writer wants room; the judge does not: a score
   * that moves sixty points on the same work between two runs is not a measure of the work.
   */
  temperature?: number;
};

export type ModelResult = {
  text: string;
  tokensIn: number;
  tokensOut: number;
  provider: string;
  /**
   * Why the endpoint stopped generating. `length` means the answer was cut at the token cap — a
   * different fault from a model that answered in prose, and the two need different fixes. Absent
   * when the endpoint does not report it.
   */
  finishReason?: string;
};

export interface ModelProvider {
  readonly key: string;
  generate(req: ModelRequest, permit: SpendPermit): Promise<ModelResult>;
}

/**
 * The provider's own words on a failure, trimmed for an error message.
 *
 * A status alone cost a debugging round: Google answered `404` and the reason — the model
 * is closed to new users, and another one is named — was thrown away with the body. The
 * body is what the model vendor says, so it belongs in the error the run records.
 */
/**
 * What one answered call spent, written where the call happened.
 *
 * The ledger is one function in the database (`record_model_usage`, live as `0235`), and the permit hands
 * the provider the closure that calls it — so a route written tomorrow records without knowing it does.
 * A recording that fails never fails the answer: the merchant already has it, and the failure is logged.
 */
async function chargeCall(permit: SpendPermit, result: ModelResult): Promise<void> {
  if (!permit.record) return;
  try {
    await permit.record({ model: result.provider ?? null, tokensIn: result.tokensIn ?? null, tokensOut: result.tokensOut ?? null });
  } catch (caught) {
    if (typeof console !== "undefined") console.error("[usage] a paid call was not recorded", caught instanceof Error ? caught.message : String(caught));
  }
}

/** The price of a call, exposed so the ledger and the run's own cost agree. */
export function callCost(model: string | null, tokensIn: number | null, tokensOut: number | null): number | null {
  return costUsd({ model, tokensIn, tokensOut });
}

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
  async generate(_req: ModelRequest, permit: SpendPermit): Promise<ModelResult> {
    assertSpendPermit(permit);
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

  async generate(req: ModelRequest, permit: SpendPermit): Promise<ModelResult> {
    assertSpendPermit(permit);
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      // A provider that stops answering must fail the stage, not hold the request until the
      // Worker is killed and the stage is left running forever.
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      headers: {
        "content-type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-5",
        max_tokens: clampMaxTokens(req.maxTokens, 2048),
        ...(req.temperature === undefined ? {} : { temperature: req.temperature }),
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
    const result: ModelResult = {
      text,
      tokensIn: data.usage?.input_tokens ?? 0,
      tokensOut: data.usage?.output_tokens ?? 0,
      provider: this.key,
    };
    await chargeCall(permit, result);
    return result;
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

  async generate(req: ModelRequest, permit: SpendPermit): Promise<ModelResult> {
    assertSpendPermit(permit);
    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      // A provider that stops answering must fail the stage, not hold the request until the
      // Worker is killed and the stage is left running forever.
      signal: AbortSignal.timeout(MODEL_TIMEOUT_MS),
      headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({
        model: this.model,
        max_tokens: clampMaxTokens(req.maxTokens, 2048),
        ...(req.temperature === undefined ? {} : { temperature: req.temperature }),
        // Every caller of this provider asks for one JSON object (stage output, judge verdict,
        // repair). Saying so to the endpoint is the difference between a model that answers in
        // prose and a refusal we have to retry: an unparseable answer was 10 of 28 calls in the
        // first full run. Gemini's compatibility layer understands the same field.
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.prompt },
        ],
      }),
    });
    if (!res.ok) throw new Error(`model_request_failed:${res.status}:${await shortBody(res)}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content ?? "";
    const result: ModelResult = {
      text,
      tokensIn: data.usage?.prompt_tokens ?? 0,
      tokensOut: data.usage?.completion_tokens ?? 0,
      provider: this.key,
      ...(data.choices?.[0]?.finish_reason ? { finishReason: String(data.choices[0].finish_reason) } : {}),
    };
    await chargeCall(permit, result);
    return result;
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

  async generate(req: ModelRequest, permit: SpendPermit): Promise<ModelResult> {
    assertSpendPermit(permit);
    const out = (await this.binding.run(this.model, {
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.prompt },
      ],
      max_tokens: clampMaxTokens(req.maxTokens, 2048),
      ...(req.temperature === undefined ? {} : { temperature: req.temperature }),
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
    const result: ModelResult = {
      text,
      tokensIn: out.usage?.prompt_tokens ?? 0,
      tokensOut: out.usage?.completion_tokens ?? 0,
      provider: this.key,
    };
    await chargeCall(permit, result);
    return result;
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

/** A quota or a rate limit is a reason to try the next provider, not a reason to fail the item. */
export function isRetryableModelError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /\b(429|409|500|502|503)\b|quota|rate.?limit|overloaded|capacity/i.test(message);
}

/**
 * A key or a model the provider will not accept belongs to that provider, not to the item.
 * Retrying it is pointless — the same key will be refused again — but failing the whole call is
 * wrong too: the next provider in the chain may answer. This is the difference between «this key
 * is bad» and «the request is bad», and only the second one is the caller's problem.
 */
export function isProviderRejection(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /\b(401|403|404)\b|invalid.?api.?key|unauthorized|permission.?denied|model.?not.?found/i.test(message);
}

/**
 * Several providers behind one call: Gemini, then Groq, then Workers AI.
 *
 * The free quotas run out daily, and a batch that dies on a 429 loses the work already written.
 * So each provider gets a short retry with backoff, and when it is still exhausted the next one
 * answers. The provider that actually answered is named in the result.
 */
export class ChainProvider implements ModelProvider {
  readonly key: string;
  constructor(private readonly providers: ModelProvider[], private readonly waits: number[] = [1200, 4000]) {
    this.key = providers[0]?.key ?? "none";
  }

  async generate(req: ModelRequest, permit: SpendPermit): Promise<ModelResult> {
    assertSpendPermit(permit);
    const failures: string[] = [];
    // سطر لكل مزوّد اتجرّب: الاسم + السبب. من غير السطر ده، `429 provider_quota` على الشاشة مابيفرقش
    // بين «الحصة خلصت» و«الـbinding مش موجود» — وده بالظبط اللي ضيّع وقت على الحي.
    const note = (provider: string, reason: string) => {
      if (typeof console !== "undefined") console.warn(`[model] ${provider}: ${reason}`);
    };
    for (const provider of this.providers) {
      for (let attempt = 0; attempt <= this.waits.length; attempt += 1) {
        try {
          const result = await provider.generate(req, permit);
          // مزوّد بيرجّع `{ text: undefined }` (موديل رد بـtool_calls، أو شكل رد جديد) كان بيوقع السلسلة
          // كلها بـ`Cannot read properties of undefined (reading 'trim')` — 500 بجسم فاضي على الشاشة.
          // الرد الفاضي بيتحسب فاضي، والسلسلة تكمّل للمزوّد اللي بعده.
          const answered = typeof result.text === "string" ? result.text : "";
          if (answered.trim()) return { ...result, text: answered, provider: provider.key };
          failures.push(`${provider.key}:empty`);
          note(provider.key, "رد فاضي");
          break;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          if (err instanceof NoModelKeyError) { failures.push(`${provider.key}:no_key`); note(provider.key, "مفيش مفتاح"); break; }
          // The provider refuses this key or model: the next provider answers, and the reason is
          // kept so a chain that fails everywhere says which provider refused what.
          if (isProviderRejection(err)) { failures.push(`${provider.key}:${message.slice(0, 80)}`); note(provider.key, `رفض: ${message.slice(0, 80)}`); break; }
          if (!isRetryableModelError(err)) throw err;
          failures.push(`${provider.key}:${message.slice(0, 80)}`);
          note(provider.key, `محاولة ${attempt + 1}: ${message.slice(0, 80)}`);
          if (attempt < this.waits.length) await new Promise((r) => setTimeout(r, this.waits[attempt]!));
        }
      }
    }
    throw new Error(`all_providers_exhausted: ${failures.slice(-4).join(" · ")}`);
  }
}

/**
 * Every provider this deployment could use, each on its own. The chain is built from this list,
 * and the check endpoint asks each one separately: «the chain answered» does not say which key is
 * dead, and a dead key the chain hides is a failure nobody notices.
 */
export function providerCandidates(
  env: Record<string, string | undefined> = process.env,
  cloudflareAi?: CloudflareAiBinding,
  model?: string,
): ModelProvider[] {
  // Any OpenAI-compatible provider works through the same three variables: Groq, OpenRouter,
  // Gemini's compatibility endpoint, Cerebras, Mistral. The generic names are read first so a
  // Gemini key does not have to be called GROQ_API_KEY to be used, and the older names keep
  // working so an existing deployment does not go dark on a rename.
  const candidates: ModelProvider[] = [];

  const compatKey = env.AI_API_KEY?.trim();
  if (compatKey) {
    candidates.push(new OpenAICompatProvider(compatKey, {
      key: "openai_compatible",
      baseUrl: env.AI_BASE_URL?.trim() || "https://generativelanguage.googleapis.com/v1beta/openai",
      model: model?.trim() || env.AI_MODEL?.trim() || "gemini-3.5-flash-lite",
    }));
  }

  const groqKey = env.GROQ_API_KEY?.trim();
  if (groqKey) {
    candidates.push(new OpenAICompatProvider(groqKey, {
      key: "groq",
      baseUrl: env.GROQ_BASE_URL?.trim() || "https://api.groq.com/openai/v1",
      model: model?.trim() || env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    }));
  }

  const anthropic = env.ANTHROPIC_API_KEY?.trim();
  if (anthropic) candidates.push(new ClaudeProvider(anthropic));

  if (cloudflareAi) {
    candidates.push(new CloudflareAiProvider(cloudflareAi, env.CLOUDFLARE_AI_MODEL?.trim() || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"));
  }

  return candidates;
}

export function createProvider(
  env: Record<string, string | undefined> = process.env,
  cloudflareAi?: CloudflareAiBinding,
  /** Overrides the configured model for this one provider — the router's way in. */
  model?: string,
  /** The provider to try first, by its key name, from the workspace's settings. */
  preferred?: string,
): ModelProvider {
  const candidates = providerCandidates(env, cloudflareAi, model);

  if (candidates.length === 0) return new MissingKeyProvider();
  // Which provider answers first is the owner's choice, and it is a setting, not a deploy: the
  // free quotas differ by provider and one of them going dark must not need a code change.
  const first = preferred?.trim();
  const ordered = first ? [...candidates].sort((a, b) => (a.key === first ? -1 : b.key === first ? 1 : 0)) : candidates;
  if (ordered.length === 1) return ordered[0]!;
  return new ChainProvider(ordered);
}
