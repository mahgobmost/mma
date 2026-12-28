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
  /**
   * When this method is the right one. A library of three hundred cannot be loaded whole: this line
   * is what lets the selector choose five, and what a reader uses to know why those five.
   */
  when_to_use?: string;
  /** The field it belongs to, for the coverage count and for reading the library by subject. */
  domain?: string;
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
export function selectSkills(stage: string, context: string, limit = 6): Picked[] {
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
/**
 * The prompt budget for one stage's skills. Six thousand characters is roughly a tenth of the
 * prompt: enough for six methods with their bar, and small enough that the contract and the brand
 * brain still fit. The budget is enforced here, not hoped for.
 */
export const SKILL_BLOCK_BUDGET = 6000;
/** How much of a method's body travels. The steps fit; the essay does not. */
const BODY_CHARS = 320;

export function skillsBlock(picked: Picked[]): string {
  if (!picked.length) return "";
  const header = "## المهارات اللي المرحلة دي بتشتغل بيها\n\nدي طرق تفكير وأمثلة — مش نصوص تتلزق. استخدم الطريقة، واكتب من عندك بكلام البراند والجمهور.";
  const render = (entry: Picked, withExamples: boolean): string => {
    const { skill, why } = entry;
    const body = skill.body.length > BODY_CHARS ? `${skill.body.slice(0, BODY_CHARS)}…` : skill.body;
    return [
      `### مهارة: ${skill.name} (${skill.id}) — اتختارت لأن ${why}`,
      skill.when_to_use ? `إمتى تُستخدم: ${skill.when_to_use}` : "",
      body,
      withExamples && skill.examples.length ? `أمثلة محلولة:\n${skill.examples.map((example) => `- ${example}`).join("\n")}` : "",
      `معيار القبول: ${skill.quality_bar.accept.join(" · ")}`,
      `بيترفض: ${skill.quality_bar.reject.join(" · ")}`,
    ].filter(Boolean).join("\n");
  };
  // Examples first, then the rest: a block over budget keeps every method and its bar, and loses
  // the worked examples rather than the method. A silent cut is worse than a stated one, so the
  // block says when examples were dropped.
  let parts = picked.map((entry) => render(entry, true));
  let text = [header, ...parts].join("\n\n");
  if (text.length > SKILL_BLOCK_BUDGET) {
    parts = picked.map((entry) => render(entry, false));
    text = [header, ...parts, "", "(الأمثلة المحلولة اتشالت من البلوك ده عشان ميزانية البرومبت — الطريقة والمعيار موجودين.)"].join("\n\n");
  }
  return text;
}

export function skillIds(picked: Picked[]): string[] {
  return picked.map((entry) => entry.skill.id);
}

/** One line per stage, for a report that has to say what was loaded. */
export function describeLoad(picked: Picked[]): string {
  return picked.length ? picked.map((entry) => `${entry.skill.id}: ${entry.skill.name}`).join(" · ") : "مفيش مهارات مسجّلة للمرحلة دي";
}
