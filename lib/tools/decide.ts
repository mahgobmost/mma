// What a stage asked for, and whether it was allowed: recorded, never thrown.
//
// A stage that wants a tool says so in `tool_calls`. Deciding happens here, outside the model's reach,
// and every answer — allowed or refused — becomes a line in the run's report. A refusal is a fact about
// the run, not a crash: the stage keeps its text, the run keeps going, and the report says which tool
// was asked for and why it was not granted. Silence would let a stage look like it used a tool it never
// had.
import { TOOL_BY_KEY, toolLayerEnabled, validateCall, type Grant, type ToolCall } from "./registry";

export type ToolDecision = {
  tool: string;
  /** The effect the tool declares, or null when the key is not a tool at all. */
  effect: string | null;
  accepted: boolean;
  /** The reason, in the words the run screen shows. Empty when accepted. */
  reason: string;
  /** Where the permission came from — a named grant, or that there was none. */
  grantFrom: string;
};

type Readable = { tool_calls?: unknown } | Record<string, unknown>;

/** The calls a stage asked for. A malformed entry is reported, never silently dropped. */
export function toolCallsIn(output: Readable): { calls: ToolCall[]; malformed: string[] } {
  const raw = Array.isArray(output.tool_calls) ? output.tool_calls : [];
  const calls: ToolCall[] = [];
  const malformed: string[] = [];
  raw.forEach((entry, index) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      malformed.push(`tool_call_malformed: العنصر ${index} مش كائن {tool, args}.`);
      return;
    }
    const tool = (entry as { tool?: unknown }).tool;
    const args = (entry as { args?: unknown }).args;
    if (typeof tool !== "string" || !tool.trim()) {
      malformed.push(`tool_call_malformed: العنصر ${index} من غير اسم أداة.`);
      return;
    }
    if (args !== undefined && (typeof args !== "object" || args === null || Array.isArray(args))) {
      malformed.push(`tool_call_malformed: العنصر ${index} args مش كائن.`);
      return;
    }
    calls.push({ tool: tool.trim(), args: (args ?? {}) as Record<string, unknown> });
  });
  return { calls, malformed };
}

/** Which grant cleared a call, so the report can name where the permission came from. */
function grantSource(toolKey: string, grants: Grant[]): string {
  const tool = TOOL_BY_KEY[toolKey];
  if (!tool) return "مفيش أداة بالاسم ده";
  const covering = grants.find((grant) => {
    const reaches = ["read", "external", "write", "spend"].indexOf(grant.effect) >= ["read", "external", "write", "spend"].indexOf(tool.effect);
    const names = !grant.tools || grant.tools.includes(toolKey);
    return reaches && names;
  });
  return covering ? (covering.from ?? "تفويض غير مسمّى") : "مفيش تفويض";
}

/**
 * Decide every call. Returns nothing when the layer is off — with it off, a run is exactly the run it
 * was before this existed, and `tool_calls` in an answer is ignored rather than half-honoured.
 */
export function decideToolCalls(output: Readable, grants: Grant[], env: Record<string, string | undefined> = process.env): ToolDecision[] {
  if (!toolLayerEnabled(env)) return [];
  const { calls, malformed } = toolCallsIn(output);
  const decisions: ToolDecision[] = malformed.map((reason) => ({ tool: "?", effect: null, accepted: false, reason, grantFrom: "مفيش تفويض" }));
  for (const call of calls) {
    const check = validateCall(call, grants, env);
    const tool = TOOL_BY_KEY[call.tool];
    decisions.push({
      tool: call.tool,
      effect: tool ? tool.effect : null,
      accepted: check.ok,
      reason: check.ok ? "" : check.errors.join(" · "),
      grantFrom: grantSource(call.tool, grants),
    });
  }
  return decisions;
}

/** The lines the run report carries. One per call, allowed or refused. */
export function toolReportLines(decisions: ToolDecision[]): string[] {
  // A field that was never recorded can arrive as the word "undefined", as null, or as an empty string,
  // depending on whether it came from a live decision or from a row written by an older run. All three
  // mean the same thing on the screen, and none of them belongs in a sentence a merchant reads.
  const clean = (value: string | null | undefined): string => {
    const text = (value ?? "").trim();
    return text === "undefined" || text === "null" ? "" : text;
  };
  return decisions.map((decision) => {
    const state = decision.accepted ? "اتنادت" : "مترفضة";
    const tool = clean(decision.tool);
    // «أداة أداة غير معروفة» is what a missing name printed once; the fallback is already a sentence.
    const named = tool && tool !== "?" ? `أداة ${tool}` : "أداة غير معروفة";
    const effect = clean(decision.effect) || "مش معروفة";
    const grant = clean(decision.grantFrom) || "مش مسجّل";
    const reason = decision.accepted ? "" : clean(decision.reason);
    return `${named} (${effect}) ${state} · التفويض: ${grant}${reason ? ` — ${reason}` : ""}`;
  });
}

/** True when at least one call was refused, so the caller can mark the stage without failing it. */
export function anyRefused(decisions: ToolDecision[]): boolean {
  return decisions.some((decision) => !decision.accepted);
}
