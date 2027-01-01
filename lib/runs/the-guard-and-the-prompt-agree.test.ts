// «البوابة بتقيس عقد مش مكتوب في التعليمة» — اتكرر تلات مرات في يوم واحد: `agent_9` (الإعلان بدل الشغل)،
// `agent_10` (التلات مسارات والمقايضة)، `agent_11` (الشعار والنداءات والأسئلة). وكل مرة اتعرفنا عليها من
// تشغيلة حقيقية بعد ما المراحل اللي قبلها اتحرقت.
//
// الاختبار ده بيسأل السؤال قبل الحي، وفي الاتجاهين:
//   ١) حقل البوابة بتطلبه من مرحلة — تعليمة المرحلة بتنطق بيه؟
//   ٢) حقل المرحلة بتطلعه — حد بيقراه بعدها؟ (مخرج محدش بيستخدمه = مرحلة مالهاش لازمة)
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AGENT_CATALOG } from "@/lib/agents/catalog";

const execute = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");

/**
 * كل الكود اللي بيقرا البراند برين: الشاشات والقواعد، من غير تعليمات الوكلات ومن غير الاختبارات.
 * «محدش بيقراه» يعني مفيش شاشة ولا قاعدة ولا مرحلة بتلمسه — مش إن البوابة بس ماسكاه.
 */
function corpus(): string {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      if (name === "node_modules" || name === ".next" || name.startsWith(".")) continue;
      const path = join(dir, name);
      const stat = statSync(path);
      if (stat.isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) && !path.endsWith("agents/catalog.ts") && !path.endsWith("runs/execute.ts")) files.push(path);
    }
  };
  for (const dir of ["app", "components", "lib"]) walk(join(process.cwd(), dir));
  return files.map((file) => readFileSync(file, "utf8")).join("\n");
}

const code = corpus();

/** الحقول اللي بوابة كل مرحلة بتقراها من المخرج. */
function guardFields(): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const blocks = execute.split(/if \(agentKey === "(agent_\d+)"\)/);
  for (let i = 1; i < blocks.length; i += 2) {
    const key = blocks[i] ?? "";
    const body = blocks[i + 1] ?? "";
    const fields = [...new Set([...body.matchAll(/updateValue\("([a-z_]+\.[a-z_]+)"\)/g)].map((m) => String(m[1] ?? "")))].filter(Boolean);
    if (key && fields.length) out.set(key, (out.get(key) ?? []).concat(fields));
  }
  return out;
}

/** الحقول اللي تعليمة المرحلة بتقول إنها بتكتبها. */
function writtenFields(prompt: string): string[] {
  const line = prompt.split("\n").find((row) => row.includes("brand_brain_updates:"));
  if (!line) return [];
  return [...line.matchAll(/([a-z_]+\.[a-z_]+)/g)].map((m) => String(m[1] ?? "")).filter(Boolean);
}

/**
 * حقول بقراها من مرحلة سابقة، مش من مخرج المرحلة اللي بوابتها بتقراها.
 *
 * `agent_13` بيقيس إن الرسالة الأساسية من كلمات الجمهور — الرسالة من `agent_11` ولغة الجمهور من
 * `agent_9`، فالمرحلتين دول مسؤولين عنها، والاختبار مايطلبش من `agent_13` إنه يكتبها.
 */
const UPSTREAM: Record<string, string[]> = {
  agent_13: ["audience.language", "messaging.core_message"],
};

const prompts = new Map(AGENT_CATALOG.map((agent) => [agent.key, agent.sourceText]));
const guards = guardFields();

describe("البوابة والتعليمة بيتكلموا عن نفس الحقول", () => {
  it("كل حقل البوابة بتطلبه من مرحلة مذكور في تعليمة المرحلة", () => {
    const gaps: string[] = [];
    for (const [key, fields] of guards) {
      const prompt = prompts.get(key) ?? "";
      const upstream = UPSTREAM[key] ?? [];
      for (const field of fields) {
        if (upstream.includes(field)) continue;
        if (!prompt.includes(field)) gaps.push(`${key}: ${field}`);
      }
    }
    expect(gaps, `حقول البوابة بتطلبها والتعليمة مابتنطقش بيها:\n${gaps.join("\n")}`).toEqual([]);
  });

  it("والحقول اللي البوابة بتقراها من مرحلة سابقة مالهاش داعي تتكتب في تعليمتها", () => {
    for (const [key, fields] of Object.entries(UPSTREAM)) {
      const prompt = prompts.get(key) ?? "";
      for (const field of fields) expect(prompt, `${key} بيطلب كتابة ${field} وهو جاي من مرحلة قبله`).not.toContain(field);
    }
  });

  // الدَّين الحالي: حقول مرحلة بتقول إنها بتكتبها، ومفيش شاشة ولا قاعدة ولا مرحلة بتقراها النهارده.
  // مش مسموح يزيد حقل جديد في الليستة دي — الزيادة معناها مرحلة بتطلع شغل محدش بيستخدمه.
  const UNREAD_TODAY = new Set([
    "agent_8: audience.sophistication",
    "agent_24: strategy.archetype",
    "agent_11: messaging.supporting_messages",
    "agent_11: messaging.vocabulary",
    "agent_11: messaging.value_proposition",
    "agent_12: messaging.channel_matrix",
    "agent_12: messaging.journey_messages",
    "agent_13: content.pillars",
    "agent_13: content.calendar",
    "agent_13: content.formats",
    "agent_13: content.frequency",
    "agent_15: copy.ads",
    "agent_15: copy.captions",
    "agent_15: copy.scripts",
    "agent_16: media.campaign_blueprint",
    "agent_16: media.budget_plan",
    "agent_16: media.testing_roadmap",
    "agent_16: media.kill_rules",
    "agent_18: messaging.objection_responses",
    "agent_18: copy.whatsapp",
    "agent_19: lifecycle.flows",
    "agent_19: lifecycle.triggers",
    "agent_19: lifecycle.messages",
    "agent_19: lifecycle.goals",
    "agent_22: creative.losing_angles",
  ]);

  it("وكل حقل مرحلة بتقوله إنها بتكتبه، فيه حاجة بتقراه", () => {
    const read = new Set([...guards.values()].flat());
    const dead: string[] = [];
    for (const agent of AGENT_CATALOG) {
      for (const field of writtenFields(agent.sourceText)) {
        if (read.has(field)) continue;
        if (code.includes(field)) continue;
        // مذكور كمدخل في تعليمة مرحلة بعده؟ يبقى مقروء.
        const later = AGENT_CATALOG.some((other) => other.orderNo > agent.orderNo && other.sourceText.includes(field));
        if (!later) dead.push(`${agent.key}: ${field}`);
      }
    }
    const grown = dead.filter((item) => !UNREAD_TODAY.has(item));
    expect(grown, `حقول جديدة بتتكتب ومحدش بيقراها:\n${grown.join("\n")}`).toEqual([]);
  });
});
