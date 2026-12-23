// The executor: one stage of a run, end to end.
//
// It sends the agent's own prompt text — verbatim, straight from prompt_registry or
// agent_versions.source_text — plus the brand-brain context it is allowed to read, plus
// the output contract. It never rewrites, summarises or "improves" a prompt, and it has
// no mock path: with no model key the provider throws and the stage fails loudly.
//
// Dependencies are injected so the pipeline is testable end to end with an explicitly
// named stub provider and a real database writer is the only thing left to wire.
import type { ModelProvider } from "../ai/provider";
import { NoModelKeyError } from "../ai/provider";
import { canSpendRequest, type LimitState } from "../ai/limits";
import { OUTPUT_FIELDS, selfTest, validateOutput, type AgentOutput } from "./output-contract";
import { passesQualityGate } from "./scoring";

export type StageInput = {
  runId: string;
  stageNo: number;
  agentKey: string;
  /** The agent's prompt exactly as the user wrote it. */
  promptText: string;
  /** Only the brand-brain fields this agent is allowed to read. */
  brandBrain: Array<{ field: string; value: unknown; tag: string; confidence?: string | null; source?: string | null }>;
  /** Minimum quality percentage for the gate (from workspace settings). */
  qualityThreshold: number;
};

export type StageResult =
  | { status: "done"; output: AgentOutput; tokensIn: number; tokensOut: number; provider: string }
  | { status: "needs_retry"; reason: "invalid_output" | "quality_gate"; errors: string[]; raw: string; tokensIn: number; tokensOut: number }
  | { status: "failed"; reason: "no_model_key" | "daily_limit_reached" | "model_error" | "unparseable"; error: string; tokensIn: number; tokensOut: number };

/** The contract instructions appended to every call. Never part of the prompt text itself. */
export function contractInstruction(): string {
  return [
    "Output ONE JSON object and nothing else. No prose before or after it, no ``` fences.",
    "The object has exactly these keys, all present:",
    OUTPUT_FIELDS.join(", "),
    "",
    "Types, exactly:",
    "- summary, business_goal, reasoning: strings, never empty.",
    "- frameworks_used, missing_information, recommendations: arrays of strings.",
    "- facts: array of {text, tag: \"FACT\", source (non-empty string), confidence: 0-100}.",
    "- assumptions: array of {text, tag: \"ASSUMPTION\", source, confidence: 0-100}.",
    "- confidence: integer 0-100.",
    "- quality_score: integer 0-10.",
    "- next_agent: string.",
    "- brand_brain_updates: array of {field, value, tag, source}.",
    "- sources: array of {url, title}.",
    "",
    "A claim with no source is ASSUMPTION or MISSING, never FACT.",
    "Do not invent numbers, reviews, competitors, prices or legal claims. Unknown stays MISSING.",
  ].join("\n");
}

export function buildSystemPrompt(input: StageInput): string {
  return [input.promptText.trim(), "", "---", contractInstruction()].join("\n");
}

export function buildUserPrompt(input: StageInput): string {
  const brain = input.brandBrain.length
    ? input.brandBrain
        .map((f) => `- ${f.field} [${f.tag}${f.confidence ? `/${f.confidence}` : ""}]: ${typeof f.value === "string" ? f.value : JSON.stringify(f.value)}`)
        .join("\n")
    : "(البراند برين فاضي: كل حقل محتاجه هيظهر في missing_information)";
  return [
    `المشروع: ${input.runId} · المرحلة ${input.stageNo} · الوكيل ${input.agentKey}`,
    "",
    "سياق البراند برين (المصدر الوحيد للحقيقة):",
    brain,
  ].join("\n");
}

/** Pull the first JSON object out of a model answer, tolerating fences and prose. */
export function extractJson(text: string): unknown | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate: string = fenced?.[1] ?? text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

/**
 * Two shapes reach the gate, and both are the user's own:
 *  - block 36: ten named dimensions, each 0-10, pass at 85%
 *  - block 38: one `quality_score` 0-10 on the output itself
 * A dimension score wins when the agent supplied one; otherwise the single score is
 * converted to a percentage. Incomplete or invalid dimensions never pass.
 */
export function qualityGate(output: AgentOutput & { self_score?: unknown }, thresholdPercent: number): boolean {
  if (output.self_score && typeof output.self_score === "object") {
    return passesQualityGate(output.self_score, thresholdPercent);
  }
  return output.quality_score * 10 >= thresholdPercent;
}

export async function executeStage(
  input: StageInput,
  deps: { provider: ModelProvider; limit: LimitState },
): Promise<StageResult> {
  if (!canSpendRequest(deps.limit)) {
    return { status: "failed", reason: "daily_limit_reached", error: `daily_limit_reached:${deps.limit.used}/${deps.limit.limit}`, tokensIn: 0, tokensOut: 0 };
  }

  let text: string;
  let tokensIn = 0;
  let tokensOut = 0;
  let provider = deps.provider.key;
  try {
    const result = await deps.provider.generate({ system: buildSystemPrompt(input), prompt: buildUserPrompt(input) });
    text = result.text;
    tokensIn = result.tokensIn;
    tokensOut = result.tokensOut;
    provider = result.provider;
  } catch (err) {
    if (err instanceof NoModelKeyError) {
      return { status: "failed", reason: "no_model_key", error: err.message, tokensIn: 0, tokensOut: 0 };
    }
    return { status: "failed", reason: "model_error", error: err instanceof Error ? err.message : String(err), tokensIn: 0, tokensOut: 0 };
  }

  let parsed = extractJson(text);
  let errors: string[] = [];
  if (parsed === null) errors = ["unparseable"];
  else {
    const validation = validateOutput(parsed);
    const test = selfTest(parsed);
    if (!validation.ok || !test.passed) errors = [...validation.errors, ...test.failures];
  }

  // One corrective retry, quoting the exact validation errors back to the model. The
  // second answer is the one judged; a third attempt belongs to the orchestrator, not here.
  if (errors.length > 0) {
    const corrective = `${input.promptText.trim()}\n\n---\n${contractInstruction()}\n\nYour previous answer was rejected by the validator with these errors:\n- ${errors.join("\n- ")}\nReturn the corrected JSON object only.`;
    try {
      const second = await deps.provider.generate({ system: corrective, prompt: buildUserPrompt(input) });
      tokensIn += second.tokensIn;
      tokensOut += second.tokensOut;
      text = second.text;
      parsed = extractJson(second.text);
      errors = [];
      if (parsed === null) errors = ["unparseable"];
      else {
        const v2 = validateOutput(parsed);
        const t2 = selfTest(parsed);
        if (!v2.ok || !t2.passed) errors = [...v2.errors, ...t2.failures];
      }
    } catch {
      errors = errors.length ? errors : ["retry_failed"];
    }
  }

  if (parsed === null) {
    return { status: "failed", reason: "unparseable", error: "unparseable: المخرج مش JSON صالح", tokensIn, tokensOut };
  }
  if (errors.length > 0) {
    return { status: "needs_retry", reason: "invalid_output", errors, raw: text, tokensIn, tokensOut };
  }

  const output = parsed as AgentOutput;
  if (!qualityGate(output, input.qualityThreshold)) {
    return {
      status: "needs_retry",
      reason: "quality_gate",
      errors: [`quality_gate: ${output.quality_score} < ${input.qualityThreshold}`],
      raw: text,
      tokensIn,
      tokensOut,
    };
  }

  return { status: "done", output, tokensIn, tokensOut, provider };
}
