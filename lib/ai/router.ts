// Which model does which job.
//
// One model for every call is the cheap answer and the wrong one: the judge reads a finished
// document and decides whether it ships, a repair call fixes one broken field, and they should
// not cost the same. The mapping is configuration (`AI_MODEL_DEEP`, `AI_MODEL_CHEAP`), so
// changing which model judges a run never touches a call site.
import { createProvider, type CloudflareAiBinding, type ModelProvider } from "./provider";

export type TaskKind = "copy" | "analysis" | "judge" | "repair";

/**
 * The model for a task. Falls back to the single configured model, so a deployment that sets
 * only `AI_MODEL` keeps working exactly as it did.
 */
export function modelFor(kind: TaskKind, env: Record<string, string | undefined> = process.env): string {
  const base = env.AI_MODEL?.trim() || env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
  const deep = env.AI_MODEL_DEEP?.trim();
  const cheap = env.AI_MODEL_CHEAP?.trim();
  if (kind === "judge" && deep) return deep;
  if ((kind === "repair" || kind === "analysis") && cheap) return cheap;
  return base;
}

/** A provider for one kind of work. The key and base URL are shared; only the model differs. */
export function providerFor(
  kind: TaskKind,
  env: Record<string, string | undefined> = process.env,
  cloudflareAi?: CloudflareAiBinding,
  preferred?: string,
): ModelProvider {
  return createProvider(env, cloudflareAi, modelFor(kind, env), preferred);
}
