// The agent library: a custom agent has a category, can be cloned, and can be shared.
//
// The spec's custom-agents section lists Name, Owner, Version, Category, Frameworks, Prompt, Outputs,
// Tests, Share and Clone. What a clone must not do is quietly overwrite: it takes a new key, a name
// that says it is a copy, and version 1 of its own history — and a shared agent is a copy, not a
// pointer, so the person who receives it cannot edit the original by editing theirs.

export type AgentLike = {
  id: string;
  key: string;
  name: string;
  order_no: number;
  is_builtin: boolean;
  category?: string | null;
  shared?: boolean;
  deleted_at?: string | null;
};

export const AGENT_CATEGORIES = ["research", "strategy", "creative", "media", "sales", "analytics", "quality", "other"] as const;

export type AgentCategory = (typeof AGENT_CATEGORIES)[number];

export const CATEGORY_TITLES: Record<AgentCategory, string> = {
  research: "بحث",
  strategy: "استراتيجية",
  creative: "كرييتيف",
  media: "ميديا",
  sales: "بيع",
  analytics: "تحليلات",
  quality: "جودة",
  other: "غير مصنّف",
};

export type Problem = { code: string; message: string };

export function agentProblems(input: { name?: string; category?: string | null }): Problem[] {
  const problems: Problem[] = [];
  if (!input.name?.trim()) problems.push({ code: "name_missing", message: "الوكيل من غير اسم" });
  if (input.category && !AGENT_CATEGORIES.includes(input.category as AgentCategory)) {
    problems.push({ code: "category_unknown", message: `تصنيف مش معروف: ${input.category}` });
  }
  return problems;
}

/** A builtin agent is the product's own: it can be cloned, never edited or deleted from here. */
export function canEdit(agent: AgentLike): boolean {
  return !agent.is_builtin && !agent.deleted_at;
}

export function canShare(agent: AgentLike): { allowed: boolean; reason: string } {
  if (agent.is_builtin) return { allowed: true, reason: "المدمج بيتشارك كنسخة للقراءة" };
  if (agent.deleted_at) return { allowed: false, reason: "محذوف — مفيش حاجة تتشارك" };
  return { allowed: true, reason: "نسخة بتتاخد، مش رابط للنسخة الأصلية" };
}

/** A clone: new key, a name that says copy, the next order number, version 1 of its own. */
export function cloneOf(agent: AgentLike, existing: AgentLike[]): { key: string; name: string; order_no: number; category: string | null } {
  const base = agent.key.replace(/^custom-/, "").slice(0, 12) || "agent";
  let suffix = 1;
  let key = `custom-${base}-copy`;
  const keys = new Set(existing.map((candidate) => candidate.key));
  while (keys.has(key)) {
    suffix += 1;
    key = `custom-${base}-copy${suffix}`;
  }
  const top = existing.reduce((max, candidate) => Math.max(max, candidate.order_no), 0);
  return { key, name: `${agent.name} — نسخة`, order_no: top + 10, category: agent.category ?? null };
}

export function byCategory(agents: AgentLike[]): { category: AgentCategory; title: string; agents: AgentLike[] }[] {
  return AGENT_CATEGORIES.map((category) => ({
    category,
    title: CATEGORY_TITLES[category],
    agents: agents.filter((agent) => !agent.deleted_at && (agent.category ?? "other") === category),
  })).filter((group) => group.agents.length > 0);
}
