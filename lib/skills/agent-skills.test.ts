// The skills are the method each stage works by. These tests hold the shape: every record is
// written (not a title), ids are unique, and the stage's prompt carries the method it was given.
import { describe, expect, it } from "vitest";
import { SKILLS, describeLoad, selectSkills, skillIds, skillsBlock, skillsForStage } from "./agent-skills";
import { STAGE_ORDERS } from "../runs/stage-orders";

const STAGES = Object.keys(STAGE_ORDERS);

describe("the skill library", () => {
  it("has a unique id per skill", () => {
    const ids = SKILLS.map((skill) => skill.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("writes every record: a method, examples, and the bar", () => {
    const thin = SKILLS.filter(
      (skill) =>
        skill.body.trim().split(/\s+/).length < 25 ||
        skill.examples.length < 2 ||
        skill.quality_bar.accept.length < 2 ||
        skill.quality_bar.reject.length < 2 ||
        skill.tags.length < 2,
    );
    expect(thin.map((skill) => skill.id)).toEqual([]);
  });

  it("belongs to a stage that exists", () => {
    expect(SKILLS.filter((skill) => !STAGES.includes(skill.stage)).map((skill) => skill.id)).toEqual([]);
  });

  it("covers every stage, five skills each", () => {
    const gaps = STAGES.map((stage) => ({ stage, count: skillsForStage(stage).length })).filter((entry) => entry.count < 5);
    console.log(`[skills] ${SKILLS.length} مهارة · ${STAGES.length} مرحلة · ناقص: ${gaps.map((g) => `${g.stage}(${g.count})`).join(" ") || "مفيش"}`);
    expect(gaps).toEqual([]);
  });
});

describe("loading a stage's skills", () => {
  it("picks deterministically, and says why each was picked", () => {
    const first = selectSkills("agent_8", "بحث سوق مصر ساعة");
    const second = selectSkills("agent_8", "بحث سوق مصر ساعة");
    expect(skillIds(first)).toEqual(skillIds(second));
    expect(first.length).toBeGreaterThan(0);
    expect(first.every((entry) => entry.why.length > 0)).toBe(true);
  });

  it("puts the stage's method in the prompt, and the ids in the log line", () => {
    const picked = selectSkills("agent_11", "رسالة أساسية للجمهور");
    const block = skillsBlock(picked);
    expect(block).toContain(picked[0]!.skill.id);
    expect(block).toContain("معيار القبول");
    expect(block).toContain("مش نصوص تتلزق");
    expect(describeLoad(picked)).toContain(picked[0]!.skill.id);
  });

  it("says so out loud when a stage has no skills yet", () => {
    expect(selectSkills("agent_99", "أي سياق")).toEqual([]);
    expect(describeLoad([])).toContain("مفيش مهارات");
  });
});

describe("the prompt budget", () => {
  it("keeps every method and drops the examples when the block is over budget", () => {
    const picked = Array.from({ length: 8 }, (_, i) => ({
      skill: {
        id: `s${i}`,
        stage: "agent_15",
        name: `مهارة ${i}`,
        body: "طريقة طويلة ".repeat(80),
        examples: ["مثال ".repeat(60), "مثال تاني ".repeat(60)],
        quality_bar: { accept: ["مقبول"], reject: ["مرفوض"] },
        tags: ["كوبي"],
        when_to_use: "لما السطر محتاج زاوية",
      },
      why: "اختبار",
    }));
    const block = skillsBlock(picked);
    expect(block.length).toBeLessThanOrEqual(6000 + 400);
    expect(block).toContain("مهارة 0");
    expect(block).toContain("معيار القبول");
    expect(block).toContain("اتشالت");
  });
});
