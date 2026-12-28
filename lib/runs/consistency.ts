// The chain's rules that only make sense across stages: the brand's banned words apply to every
// stage, and no two stages may ship the same line to two different channels.
//
// Why here and not in the critic: the critic runs once, at the end, and its finding is a document.
// A stage that repeats an earlier line or uses a banned word has already been stored by then, and
// the run has already built the next stage on it. These are checked in the stage's own call, so
// the model is told what it broke while it can still fix it, and a second failure is flagged with
// the reason named.
//
// The quoting stages are exempt on purpose: the critic and the QA officer have to reproduce the
// offending line to name it. An exemption that is not written here is a trap for them.
import type { AgentOutput } from "./output-contract";

export type PriorOutput = {
  stageNo: number;
  agentKey: string;
  status: string;
  body: string | null;
  missing: string[];
  /**
   * The records the stage actually produced, in order. A summary tells the next stage what happened;
   * the records are what it can build on. The copy stage was handed the matrix's summary and no
   * matrix, so it invented angles — the data existed and never travelled.
   */
  recommendations?: string[];
};

/**
 * Stages whose job is to write the offending word down: the critic and the QA officer quote it to
 * name it, and the brand-limits stage is the one that decides which words are banned in the first
 * place. Enforcing the list on the stage that writes it would refuse its whole job.
 */
const QUOTING_STAGES = new Set(["agent_26", "agent_21", "agent_24"]);

function normalize(text: string): string {
  return String(text ?? "")
    .replace(/[\u064B-\u0652]/g, "")
    .replace(/[«»"'`]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function bannedFrom(brandBrain: Array<{ field: string; value: unknown }>): string[] {
  const raw = brandBrain.find((f) => f.field === "messaging.banned_words")?.value
    ?? brandBrain.find((f) => f.field === "messaging.voice_guardrails")?.value;
  return (Array.isArray(raw) ? raw : String(raw ?? "").split(/[·•,\n]+/))
    .map((w) => normalize(String(w)))
    .filter((w) => w.length > 1);
}

/**
 * What this stage broke that no single-stage check can see. Empty means the chain still holds.
 */
export function crossStageViolations(
  agentKey: string | undefined,
  output: AgentOutput,
  prior: PriorOutput[],
  brandBrain: Array<{ field: string; value: unknown }> = [],
): string[] {
  const out: string[] = [];
  const key = String(agentKey ?? "");
  const quoting = QUOTING_STAGES.has(key);

  const own = [
    output.summary,
    output.business_goal,
    output.reasoning,
    ...(output.recommendations ?? []),
    ...(output.brand_brain_updates ?? []).map((u) => String(u?.value ?? "")),
  ].join(" \n ");
  const ownNormalized = normalize(own);

  // The brand's banned words are the brand's, in every stage — not only in the two that write copy.
  if (!quoting) {
    const hit = bannedFrom(brandBrain).filter((word) => ownNormalized.includes(word));
    if (hit.length) {
      out.push(`forbidden_word_used: ${hit.slice(0, 3).join(" · ")} — الكلمة دي ممنوعة في البراند برين، والقاعدة على كل مرحلة مش على الكوبي بس.`);
    }
  }

  // The same line in two stages is the same message reused on another channel, and the roster
  // refuses it: every journey stage has to say it differently.
  if (!quoting) {
    const earlier = new Set<string>();
    for (const stage of prior) {
      for (const line of String(stage.body ?? "").split(/\n+/)) {
        const text = normalize(line);
        if (text.length >= 20) earlier.add(text);
      }
    }
    const repeated = (output.recommendations ?? [])
      .map((line) => String(line))
      .filter((line) => {
        const text = normalize(line);
        return text.length >= 20 && earlier.has(text);
      });
    if (repeated.length) {
      out.push(`repeated_line: ${repeated.length} سطر مكرر حرفيًا من مرحلة سابقة — «${String(repeated[0] ?? "").slice(0, 60)}». نفس الرسالة على قناة تانية مرفوضة.`);
    }
  }

  return out;
}
