// The approval gates: which stages stop the chain for a person, and what each gate is for.
//
// The spec's approvals section lists positioning, offer, pricing, publishing, campaign launch, budget
// increase and brand changes. The chain already stopped after positioning (agent_10), but that
// position was a constant in the route. Here it is data: a gate names the stage it sits after, the
// reason it exists, and whether it blocks the chain or only records that someone should look.
//
// A gate that blocks is a pause, not a failure: the run parks at `paused_approval` and resumes with
// the same call. A gate that only records leaves the chain moving and puts a row in approvals.

export type GateKind = "positioning" | "offer" | "pricing" | "publishing" | "launch" | "budget" | "brand_change";

export type Gate = {
  kind: GateKind;
  title: string;
  /** The roster agent whose completion reaches this gate. */
  after: string;
  blocks: boolean;
  reason: string;
};

export const GATES: Gate[] = [
  { kind: "positioning", title: "التموضع", after: "agent_10", blocks: true, reason: "التموضع بيحدد كل اللي بعده — تعديله بعد كده بيكلّف إعادة كتابة" },
  { kind: "offer", title: "العرض", after: "agent_27", blocks: true, reason: "العرض بيحدد السعر والهامش، والقرار مش قرار نسخ" },
  { kind: "pricing", title: "السعر", after: "agent_27", blocks: false, reason: "السعر بيتسجل للمراجعة، ومش بيوقف السلسلة" },
  { kind: "publishing", title: "النشر", after: "agent_17", blocks: true, reason: "اللاندنج بتتنشر للناس — مش ملف داخلي" },
  { kind: "launch", title: "إطلاق الحملة", after: "agent_16", blocks: true, reason: "الإطلاق بيصرف فلوس" },
  { kind: "budget", title: "زيادة الميزانية", after: "agent_16", blocks: true, reason: "زيادة الميزانية صرف جديد" },
  { kind: "brand_change", title: "تغيير البراند", after: "agent_24", blocks: true, reason: "تغيير البراند بيأثر على كل مخرج بعده" },
];

/** The gates a stage reaches, in the order they are listed. */
export function gatesAfter(agentKey: string): Gate[] {
  return GATES.filter((gate) => gate.after === agentKey);
}

/** Does this stage pause the chain? Only a blocking gate does. */
export function blocksAfter(agentKey: string): boolean {
  return gatesAfter(agentKey).some((gate) => gate.blocks);
}

/** The gate the run screen shows when it pauses: the first blocking one, or null. */
export function blockingGate(agentKey: string): Gate | null {
  return gatesAfter(agentKey).find((gate) => gate.blocks) ?? null;
}

/**
 * Which gates are live. `positioning` is the default because that is what the chain has always
 * stopped at; `all` turns on every blocking gate the spec lists. It is a setting, not a code change,
 * so turning the rest on is a config edit and turning them off again is the same edit.
 */
export type GateMode = "positioning" | "all";

export function gateMode(env: Record<string, string | undefined> = process.env): GateMode {
  return (env.APPROVAL_GATES ?? "").trim().toLowerCase() === "all" ? "all" : "positioning";
}

/** The blocking gate after a stage under the current mode: null means the chain keeps going. */
export function blockingGateFor(agentKey: string, mode: GateMode = gateMode()): Gate | null {
  const blocking = gatesAfter(agentKey).filter((gate) => gate.blocks);
  if (mode === "all") return blocking[0] ?? null;
  return blocking.find((gate) => gate.kind === "positioning") ?? null;
}

export type GateProblem = { code: string; message: string };

/** A gate must point at a stage that exists, and say why it is there. */
export function gateProblems(gates: Gate[], knownAgents: string[]): GateProblem[] {
  const problems: GateProblem[] = [];
  const kinds = new Set<string>();
  for (const gate of gates) {
    if (kinds.has(gate.kind)) problems.push({ code: "duplicate_gate", message: `بوابة مكررة: ${gate.kind}` });
    kinds.add(gate.kind);
    if (!knownAgents.includes(gate.after)) problems.push({ code: "gate_stage_unknown", message: `بوابة ${gate.title} بعد مرحلة مش موجودة: ${gate.after}` });
    if (!gate.reason.trim()) problems.push({ code: "gate_without_reason", message: `بوابة ${gate.title} من غير سبب` });
  }
  if (!gates.some((gate) => gate.blocks)) problems.push({ code: "no_blocking_gate", message: "مفيش بوابة بتوقف السلسلة — كل حاجة هتتنشر لوحدها" });
  return problems;
}

/** What the approval row says, so the person reading it knows what they are approving. */
export function approvalText(gate: Gate, stageSummary: string): { title: string; body: string } {
  return {
    title: `موافقة: ${gate.title}`,
    body: `${gate.reason}\n\nاللي المرحلة وصلت له: ${stageSummary.trim() || "(مفيش ملخص مسجّل)"}`,
  };
}
