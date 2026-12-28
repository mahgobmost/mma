// The agent skills: how each stage thinks, not what it should say.
//
// A skill is a record — method, worked examples, and the bar that separates an acceptable output
// from a rejected one. It is not a stored copy: nothing here can be pasted into a page, because a
// pasted sentence is a page that says the same thing as every other page.
//
// The stage declares which of its skills it needs for this run, the final prompt is the stage
// contract plus the skills that were picked, and the ids are written to the log so an output can be
// traced back to the method that produced it.
import rows from "../../data/skills/agent-skills.json";
import { normalizeArabic } from "../text/arabic";

export type Skill = {
  id: string;
  stage: string;
  name: string;
  body: string;
  examples: string[];
  quality_bar: { accept: string[]; reject: string[] };
  tags: string[];
};

export type Picked = { skill: Skill; why: string };

export const SKILLS: Skill[] = rows as Skill[];

/** Every skill written for one stage. Empty means the stage has none yet, and that is said out loud. */
export function skillsForStage(stage: string): Skill[] {
  return SKILLS.filter((skill) => skill.stage === stage);
}

/**
 * The skills this stage loads for this run, and why each one was loaded. Deterministic: the same
 * stage and the same context pick the same skills, so a run can be repeated.
 */
export function selectSkills(stage: string, context: string, limit = 3): Picked[] {
  const pool = skillsForStage(stage);
  if (!pool.length) return [];
  const words = new Set(normalizeArabic(context).split(/[\s،.:؛!?()«»"'-]+/).filter(Boolean));
  const scored = pool.map((skill) => {
    const hits = skill.tags.filter((tag) => words.has(normalizeArabic(tag)));
    return { skill, hits, score: hits.length };
  });
  scored.sort((a, b) => (b.score - a.score) || a.skill.id.localeCompare(b.skill.id));
  const withHits = scored.filter((entry) => entry.score > 0);
  // A stage with no matching tag still loads its first skills: a stage that runs with no method at
  // all is the thing this library exists to stop.
  const chosen = (withHits.length ? withHits : scored).slice(0, Math.max(1, limit));
  return chosen.map((entry) => ({
    skill: entry.skill,
    why: entry.hits.length ? `الوسم ${entry.hits.join(" · ")} موجود في سياق المرحلة` : "تغطية أساسية للمرحلة",
  }));
}

/** The block the model reads: the method, the worked examples, and the bar it will be judged on. */
export function skillsBlock(picked: Picked[]): string {
  if (!picked.length) return "";
  const parts = picked.map(({ skill, why }) => [
    `### مهارة: ${skill.name} (${skill.id}) — اتختارت لأن ${why}`,
    skill.body,
    skill.examples.length ? `أمثلة محلولة:\n${skill.examples.map((example) => `- ${example}`).join("\n")}` : "",
    `معيار القبول: ${skill.quality_bar.accept.join(" · ")}`,
    `بيترفض: ${skill.quality_bar.reject.join(" · ")}`,
  ].filter(Boolean).join("\n"));
  return ["## المهارات اللي المرحلة دي بتشتغل بيها", "دي طرق تفكير وأمثلة — مش نصوص تتلزق. استخدم الطريقة، واكتب من عندك بكلام البراند والجمهور.", ...parts].join("\n\n");
}

export function skillIds(picked: Picked[]): string[] {
  return picked.map((entry) => entry.skill.id);
}

/** One line per stage, for a report that has to say what was loaded. */
export function describeLoad(picked: Picked[]): string {
  return picked.length ? picked.map((entry) => `${entry.skill.id}: ${entry.skill.name}`).join(" · ") : "مفيش مهارات مسجّلة للمرحلة دي";
}
