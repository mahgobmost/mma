// What each stage reads, and the rule that a stage may only read what ran before it.
//
// Why this is code and not a diagram: the chain runs one stage at a time, in the roster's order,
// and a stage that reads a later stage's output is building on something that does not exist yet
// — it either invents it or writes a paragraph about what it would do once it arrives. Both were
// stored as finished work before. The order is data (`agent_definitions.order_no`); this table is
// what the order has to satisfy, and the test beside it refuses a roster that breaks the rule.
//
// The reads are the stage's own prompt ("اللي جالك من اللي قبلك" / "المدخلات"), by agent key.
export const STAGE_READS: Record<string, string[]> = {
  agent_8: [],
  agent_9: ["agent_8"],
  agent_10: ["agent_8", "agent_9"],
  agent_24: ["agent_9", "agent_10"],
  agent_11: ["agent_8", "agent_9", "agent_10", "agent_24"],
  agent_12: ["agent_10", "agent_11"],
  agent_13: ["agent_9", "agent_10", "agent_11"],
  agent_14: ["agent_9", "agent_10", "agent_11", "agent_24"],
  agent_25: ["agent_11", "agent_14", "agent_24"],
  agent_27: ["agent_9", "agent_10", "agent_11"],
  agent_15: ["agent_11", "agent_14", "agent_24", "agent_27"],
  agent_16: ["agent_14", "agent_15"],
  agent_17: ["agent_11", "agent_15", "agent_27"],
  agent_18: ["agent_9", "agent_12", "agent_27"],
  agent_19: ["agent_11", "agent_12", "agent_27"],
  agent_20: ["agent_16", "agent_19"],
  agent_21: ["agent_15", "agent_17", "agent_18", "agent_19", "agent_20"],
  agent_22: ["agent_16", "agent_18", "agent_20"],
  agent_23: ["agent_21", "agent_22"],
  agent_26: ["agent_23"],
};

/** The execution order every workspace runs: the roster's own, from `0027`. */
export const STAGE_ORDER = [
  "agent_8", "agent_9", "agent_10", "agent_24", "agent_11", "agent_12", "agent_13", "agent_14",
  "agent_25", "agent_27", "agent_15", "agent_16", "agent_17", "agent_18", "agent_19", "agent_20",
  "agent_21", "agent_22", "agent_23", "agent_26",
] as const;

/**
 * Every read that points forward. An empty list means the order is legal: each stage's inputs
 * were produced by a stage that already ran. A non-empty list is a broken chain, named.
 */
export function orderViolations(order: readonly string[] = STAGE_ORDER): string[] {
  const position = new Map<string, number>();
  order.forEach((agent, i) => position.set(agent, i));
  const out: string[] = [];
  for (const agent of order) {
    const at = position.get(agent) ?? -1;
    for (const reads of STAGE_READS[agent] ?? []) {
      const from = position.get(reads);
      if (from === undefined) {
        out.push(`${agent} reads ${reads}, which is not in the order at all`);
      } else if (from > at) {
        out.push(`${agent} (stage ${at + 8}) reads ${reads} (stage ${from + 8}), which runs after it`);
      }
    }
  }
  return out;
}

/**
 * Which earlier stages a stage is actually handed. The prompt says "اللي جالك من اللي قبلك", and
 * until this existed the route only fed the critic: every other stage ran on the brand brain
 * alone and wrote as if it had seen the positioning, the angles and the offer. A stage that reads
 * by number gets exactly the stages in its row, and nothing else — feeding it everything spends
 * tokens and invites it to build on work that is not its input.
 */
export function stagesToFeed<T extends { agent_key: string; stage_no: number }>(
  agentKey: string,
  earlier: T[],
  criticKey = "agent_26",
): T[] {
  const ordered = [...earlier].sort((a, b) => a.stage_no - b.stage_no);
  // The critic reads the whole run: its job is consistency between stages, not one input.
  if (agentKey === criticKey) return ordered;
  const reads = new Set(STAGE_READS[agentKey] ?? []);
  return ordered.filter((stage) => reads.has(stage.agent_key));
}
