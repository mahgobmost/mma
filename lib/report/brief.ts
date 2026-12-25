// The assembled brief: one document built from the chain, not twenty stages side by side.
//
// Why: the report already prints every stage with its provenance, and a reader still has to hold
// twenty blocks in their head to know what the campaign is. This assembles the same stored text
// in the order the work happens — offer, positioning, limits, message, angles, script, copy,
// media, page, sales, lifecycle, measurement — and names the stage each line came from.
//
// Nothing is written here. Every line is a line a stage produced, and a section with no output
// says so instead of being filled in.
import { STAGE_ORDER } from "../runs/dependencies";

export type BriefStage = {
  stage_no: number;
  agent_key: string;
  status: string;
  body?: string | null;
  recommendations?: string[] | null;
};

export type BriefSection = {
  title: string;
  agent_key: string;
  stage_no: number | null;
  status: string | null;
  lines: string[];
};

/** The order a campaign is read in, by agent. The brief follows the work, not the stage numbers. */
export const BRIEF_ORDER: Array<{ title: string; agent_key: string }> = [
  { title: "العرض", agent_key: "agent_27" },
  { title: "التموضع", agent_key: "agent_10" },
  { title: "حدود البراند", agent_key: "agent_24" },
  { title: "الرسالة الأساسية", agent_key: "agent_11" },
  { title: "مصفوفة التواصل", agent_key: "agent_12" },
  { title: "أعمدة المحتوى", agent_key: "agent_13" },
  { title: "الأنجلز والهوكات", agent_key: "agent_14" },
  { title: "سكريبت الفيديو", agent_key: "agent_25" },
  { title: "الكوبي", agent_key: "agent_15" },
  { title: "الخطة الإعلانية", agent_key: "agent_16" },
  { title: "صفحة الهبوط", agent_key: "agent_17" },
  { title: "البلايبوك", agent_key: "agent_18" },
  { title: "تدفقات دورة الحياة", agent_key: "agent_19" },
  { title: "القياس", agent_key: "agent_20" },
];

const MAX_LINES = 4;

/**
 * The brief, in reading order. A stage that produced nothing is listed with no lines rather than
 * dropped: the gap is part of the campaign, and hiding it would make the brief look complete.
 */
export function buildBrief(stages: BriefStage[]): BriefSection[] {
  const byAgent = new Map(stages.map((s) => [s.agent_key, s]));
  return BRIEF_ORDER.map(({ title, agent_key }) => {
    const stage = byAgent.get(agent_key);
    if (!stage) return { title, agent_key, stage_no: null, status: null, lines: [] };
    const fromRecommendations = (stage.recommendations ?? []).map((r) => String(r).trim()).filter(Boolean);
    const fromBody = String(stage.body ?? "").split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const lines = [...fromRecommendations, ...(fromRecommendations.length ? [] : fromBody)].slice(0, MAX_LINES);
    return { title, agent_key, stage_no: stage.stage_no, status: stage.status, lines };
  });
}

/** What the brief cannot answer yet, in the owner's words: the sections with no output. */
export function briefGaps(sections: BriefSection[]): string[] {
  return sections.filter((s) => !s.lines.length).map((s) => s.title);
}

/** The chain's own order, for callers that print the brief next to the stages. */
export function briefOrder(): string[] {
  return [...STAGE_ORDER];
}
