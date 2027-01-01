// The executor: one stage of a run, end to end.
//
// It sends the agent's own prompt text — verbatim, straight from prompt_registry or
// agent_versions.source_text — plus the brand-brain context it is allowed to read, plus
// the output contract. It never rewrites, summarises or "improves" a prompt, and it has
// no mock path: with no model key the provider throws and the stage fails loudly.
//
// Dependencies are injected so the pipeline is testable end to end with an explicitly
// named stub provider and a real database writer is the only thing left to wire.
import type { ModelProvider } from "../ai/provider";
import { NoModelKeyError } from "../ai/provider";
import { isProviderQuota, isQuotaError, PROVIDER_QUOTA_MESSAGE, QUOTA_MESSAGE, type LimitState } from "../ai/limits";
import { issueSpendPermit } from "../ai/spend";
import { OUTPUT_FIELDS, selfTest, validateOutput, type AgentOutput } from "./output-contract";
import { passesQualityGate } from "./scoring";
import { extractJson, parseModelJson } from "./json";
import { STAGE_ORDERS, orderLines } from "./stage-orders";
import { crossStageViolations, type PriorOutput } from "./consistency";
import { brainLine } from "./brain-text";
import { judgeOutput, weakestDimensions, type JudgeVerdict } from "./judge";
import { normalizeValue, stemToken, valueTokens } from "./proposals";
import { MSA_MARKERS, normalizeOutputText, textQualityErrors } from "./text-quality";
import { sourceQualityErrors } from "./source-quality";
import { frameworkChoiceErrors, frameworkInstruction, frameworkLibraryInstruction, frameworkReasonEnabled } from "./framework-choice";
import { decideToolCalls, type ToolDecision } from "../tools/decide";
import { toolInstruction, toolsFor, type Grant } from "../tools/registry";
import { channelTagLine, journeyTagLine } from "../distribution";
import { evidenceBlock, type EvidencePack } from "./evidence";
import { selectSkills, skillsBlock, skillsForStage, type Picked } from "../skills/agent-skills";
import { ARTEFACT_QUOTA, announcementErrors, artefactErrors, cellsOf, duplicateAngleTagErrors, duplicateErrors, skillsUsedErrors } from "./artifact";
import { slotsFromMatrix } from "./slots";
import { selfScoreOf, selfScorePercent } from "./self-score";

export { extractJson };

export type StageInput = {
  runId: string;
  stageNo: number;
  agentKey: string;
  /** The agent's prompt exactly as the user wrote it. */
  promptText: string;
  /** Only the brand-brain fields this agent is allowed to read. */
  brandBrain: Array<{ field: string; value: unknown; tag: string; confidence?: string | null; source?: string | null }>;
  /** Minimum quality percentage for the gate (from workspace settings). */
  qualityThreshold: number;
  /**
   * Outputs of the earlier stages in this same run, for the agents whose job is to read
   * them. Only this run's rows are ever passed: a critic that could read another run's
   * outputs would judge an asset against a different brand's work.
   */
  priorOutputs?: Array<{ stageNo: number; agentKey: string; status: string; body: string | null; missing: string[]; recommendations?: string[] }>;
  /** Stages earlier in this run that are flagged: this output is built on them. */
  builtOnFlagged?: string[];
  /**
   * What the company already decided works, and what it is trying to achieve. Both are read by
   * every stage: a rule the agents never see is a rule nobody follows.
   */
  playbooks?: Array<{ kind: string; title: string; body: string }>;
  ceoMemory?: Array<{ kind: string; statement: string; metric?: string | null; target?: number | null }>;
  /**
   * What this stage is allowed to call. Empty by default: an agent has no tool until one is named for
   * it. A grant that is not here cannot be inferred from anything the model writes.
   */
  toolGrants?: Grant[];
  /**
   * The rest of the agent's own contract, when the builder recorded it. Absent means the stage reads
   * exactly the order it read before — the fields add lines, they never replace any.
   */
  agentContract?: AgentContract | null;
  /**
   * What the network actually said before this stage ran, when someone switched the gate on. Absent
   * means the stage reads exactly what it read before: the pack adds lines, it replaces nothing.
   */
  evidence?: EvidencePack | null;
};

export type AgentContract = {
  validation?: string[] | null;
  retry?: string[] | null;
  approval?: string[] | null;
  escalation?: string[] | null;
};

/**
 * The contract lines a stage reads, from the fields the builder stores. Empty when nothing was
 * recorded, so an agent created before these fields existed is unaffected.
 */
export function agentContractLines(contract: AgentContract | null | undefined): string[] {
  if (!contract) return [];
  const blocks: Array<[string, string[] | null | undefined]> = [
    ["التحقق (إيه اللي يخلي مخرجك مقبول):", contract.validation],
    ["الإعادة (لما مخرجك يترفض):", contract.retry],
    ["الاعتماد (إيه اللي ميتعملش من غير إنسان):", contract.approval],
    ["التصعيد (إمتى تسأل بدل ما تخمّن):", contract.escalation],
  ];
  const lines: string[] = [];
  for (const [title, items] of blocks) {
    const list = (items ?? []).filter((item) => typeof item === "string" && item.trim() !== "");
    if (!list.length) continue;
    if (!lines.length) lines.push("", "عقدك أنت — مسجّل على الوكيل نفسه:");
    lines.push(title, ...list.map((item) => `- ${item.trim()}`));
  }
  return lines;
}

/**
 * Extra contract lines for stages whose output is easy to write vaguely. The agent's own
 * prompt stays verbatim; this is the shape its answer has to take, nothing more.
 */
export const STAGE_CONTRACT: Record<string, string[]> = {
  agent_10: [
    "المخرج لازم يحتوي، زيادة على العقد:",
    "- جملة تموضع واحدة، في سطر واحد.",
    "- المقياس اللي التموضع هيتقاس بيه: رقم أو مؤشر واضح — مش «زيادة الوعي».",
    "- ٣ خطوات تنفيذ، كل خطوة بفعل ومسؤول ومخرَج.",
    "- إيه اللي هيتبط بيه التموضع في المنتج أو الصفحة أو الكامبين.",
  ],
};

// The critic's job is a review, not a promise to review. A stage that announces what it
// will do has produced nothing, and it used to pass the gate on a well-written sentence.
export const CRITIC_AGENT = "agent_26";
STAGE_CONTRACT[CRITIC_AGENT] = [
  "المخرج هنا مراجعة اتساق **منفّذة**، مش وصف لدورك:",
  "- سمّي كل تعارض لقيته: المرحلة أو الأصل، إيه اللي بيتعارض مع إيه، والجملة من كل ناحية.",
  "- كل تعارض يتحط في recommendations كسطر واحد بالشكل: «تعارض: <المرحلة/الأصل> ↔ <المرحلة/الأصل> — <الجملة من الناحية الأولى> / <الجملة من الناحية التانية>».",
  "- لكل تعارض، اكتب النسخة المعدّلة بالحرف في نفس السطر: «معدّل: <النص الجديد اللي يتكتب مكان المتعارض>».",
  "- لو مفيش تعارض، اكتب في summary الجملة دي بالحرف: «مفيش تعارض».",
  "- ممنوع تكتب «هيراجع» أو «سيتم مراجعة» أو أي وصف لدورك. المخرج هو نتيجة المراجعة نفسها.",
];

/**
 * The stages that still get a second, independent model call to judge them. Every other
 * stage is written once and checked by the contract: the free Workers AI allowance is
 * 10,000 neurons a day, and a writer call plus a judge call per stage spent it before the
 * chain finished. These three are the ones where a plausible-but-wrong answer costs the
 * most: the offer (numbers and margin), the copy (banned words, claims) and the critic.
 */
export const JUDGED_STAGES = new Set(["agent_27", "agent_15", "agent_26"]);

/**
 * The stages whose output goes out on a channel, at a point in the journey. Every line they
 * produce names both, so a reader can tell a TikTok hook from an email in a win-back flow —
 * and so the same message is never reused across two journey stages by accident.
 */
export const DISTRIBUTION_AGENTS = new Set(["agent_15", "agent_25", "agent_19", "agent_18", "agent_13", "agent_16"]);
for (const key of DISTRIBUTION_AGENTS) {
  STAGE_CONTRACT[key] = [
    ...(STAGE_CONTRACT[key] ?? []),
    "كل سطر في recommendations لازم يقول هو لمين وفين:",
    `- القناة: ${channelTagLine}`,
    `- مرحلة الرحلة: ${journeyTagLine}`,
    "سطر من غير الاتنين = مخرج ناقص، مش أسلوب.",
  ];
}

// The banned words are the brand's, and using one fails the stage. A rule that fails a stage
// has to be in the contract the model reads — it used to live only in the check, which is a
// trap, not a rule.
for (const key of ["agent_11", "agent_15"]) {
  STAGE_CONTRACT[key] = [
    ...(STAGE_CONTRACT[key] ?? []),
    "ممنوع تستخدم أي كلمة أو عبارة من الحقل messaging.banned_words في البراند برين — مش في النص ومش في الاقتباسات. الكلمة الممنوعة = مخرج مرفوض.",
  ];
}

// The two stages that build a table say so once, in the shape a small model can hold and a
// person can read: one row per line, its cells separated by "|". A JSON object per row was the
// old shape and it cost every row its score — the judge caps raw JSON inside a text field at 4,
// and the copy is read by a person, so the row is text from the start.
for (const key of ["agent_14", "agent_15"]) {
  STAGE_CONTRACT[key] = [
    ...(STAGE_CONTRACT[key] ?? []),
    "لو المخرج جدول: كل سطر في recommendations يبقى صف واحد، والخانات مفصولة بـ «|» — من غير JSON ومن غير أقواس.",
    "شكل مقبول: الهوك | الجسم | الدليل | الطلب | القناة | الرحلة | الشكل",
    "سطر فيه كائن JSON مرفوض: الجدول بيتقرا بعين بشر، والـJSON بيمنع ده.",
  ];
}

// The audience's own words are quoted speech, not a description of it. The check refuses an
// unquoted segment, so the contract has to say so.
STAGE_CONTRACT["agent_11"] = [
  ...(STAGE_CONTRACT["agent_11"] ?? []),
  "لو كتبت audience.language أو audience.vocabulary: كل سطر جملة عميل بين تنصيصين «...» زي ما بيقولها بالحرف، ومفصولة بـ«·». وصف لكلامه مش جملة — والفحص بيرفضه.",
  "messaging.tagline: سطر واحد، ٨ كلمات أو أقل، من غير رقم مش موجود في البراند برين. الشعار بيقعد في دماغ العميل مش بيشرح المنتج.",
  "messaging.cta_library: ٦ نداءات على الأقل، سطر لكل نداء بأربع خانات مفصولة بـ«←»: نص النداء ← القناة ← مرحلة الوعي ← امتى تستخدمه. النداء بفعل في صيغة الأمر وبكلمة من audience.language.",
  "messaging.faq: ٥ أسئلة على الأقل، سطر لكل سؤال بثلاث خانات مفصولة بـ«←»: السؤال ← الرد ← الاعتراض اللي بيغطيه. السؤال بكلام الجمهور مش بكلام الشركة، والرد من غير رقم أو وعد مش موجود في البراند برين.",
];

// One repeatable message: short, and in the words the audience actually uses.
STAGE_CONTRACT["agent_13"] = [
  ...(STAGE_CONTRACT["agent_13"] ?? []),
  "messaging.core_message: جملة واحدة، ١٥ كلمة أو أقل، وفيها كلمة واحدة على الأقل من audience.language بالحرف.",
];

// A flow with no exit keeps messaging a customer forever, and a landing page may not invent
// a number. Both fail the stage, so both are stated here.
STAGE_CONTRACT["agent_19"] = [
  ...(STAGE_CONTRACT["agent_19"] ?? []),
  "كل تدفق في recommendations سطر واحد فيه ٦ خانات مفصولة بـ«←»: التدفق ← المشغّل ← القناة ← النص ← شرط الخروج ← المقياس. تدفق من غير شرط خروج = مخرج مرفوض.",
  "أي رقم في offers.page_copy أو offers.guarantees أو offers.objection_handling لازم يكون موجود في البراند برين. رقم مش موجود = مخرج مرفوض.",
];

// A recommendation from the analyst is a decision, not a wish: the action, the number it
// was built on, what happens if the number is right, and when we judge it. The prompt asks
// for those four columns; without them the owner reads a paragraph and still does not know
// what to stop or continue today.
STAGE_CONTRACT["agent_20"] = [
  ...(STAGE_CONTRACT["agent_20"] ?? []),
  "كل سطر في recommendations فيه ٤ خانات مفصولة بـ«←»: الفعل ← الرقم اللي بنيت عليه ومصدره ← اللي هيحصل لو الرقم صح ← إمتى نحكم. سطر ناقص خانة = مخرج مرفوض.",
  "الخانة التانية تسمّي المصدر بالاسم (البراند برين أو مرحلة قبلها) — «الأرقام بتقول» مش مصدر.",
  "لو مفيش أرقام حملات، recommendations تفضل أفعال بتتاخد قبل الأرقام (إيه اللي يتقاس من أول يوم). «نحتاج نجمع بيانات أكتر» لوحدها = مخرج مرفوض.",
];

// Every stage carries its written order: what it takes, what it gives, what it refuses. It is
// appended here, in one place, so no stage can be run without one — and so the rules the checks
// enforce are always in the text the model was given.
for (const [key, order] of Object.entries(STAGE_ORDERS)) {
  if (!order) continue;
  STAGE_CONTRACT[key] = [...(STAGE_CONTRACT[key] ?? []), ...orderLines(key)];
}

/** How many «←»-separated columns a line has. One column means no separator at all. */
function columns(line: string): number {
  return (String(line).match(/←/g) ?? []).length + 1;
}

/** Words that announce the review instead of doing it. */
const INTENT_ONLY = /(هيراجع|هتراجع|سيتم مراجعة|سيقوم بمراجعة|هيقوم بمراجعة|سيتم التحقق|will review|will be reviewed|is going to review)/i;
/** A verdict: either a named conflict or an explicit "none". */
const HAS_VERDICT = /(تعارض|مفيش تعارض)/;

/**
 * Rules that belong to one stage, checked after the shared contract. They are errors like
 * any other: the same corrective retry runs, and a second failure is rejected with the
 * reason named — never stored as a finished output.
 */
export function stageViolations(
  agentKey: string | undefined,
  output: AgentOutput,
  brandBrain: Array<{ field: string; value: unknown }> = [],
): string[] {
  const out: string[] = [];
  const updates = Array.isArray(output.brand_brain_updates) ? output.brand_brain_updates : [];
  const updateValue = (field: string) => updates.find((u) => String(u?.field) === field)?.value;
  const brainValue = (field: string) => brandBrain.find((f) => f.field === field)?.value;

  if (agentKey === CRITIC_AGENT) {
    const text = [output.summary, output.business_goal, output.reasoning, ...output.recommendations, ...output.facts.map((f) => f.text), ...output.assumptions.map((a) => a.text)].join(" \n ");
    if (!HAS_VERDICT.test(text)) {
      out.push("critic_no_verdict: مخرج المرحلة 26 لازم يسمّي كل تعارض لقاه (المرحلة/الأصل + إيه اللي بيتعارض + الجملة من كل ناحية) أو يقول «مفيش تعارض» — وصف الدور مش نتيجة.");
    } else if (INTENT_ONLY.test(text) && !/تعارض:/.test(text)) {
      out.push("critic_intent_only: المخرج بيعلن إنه هيراجع بدل ما ينفّذ المراجعة.");
    } else if (/تعارض:/.test(text) && !/معدّل:/.test(text)) {
      // Naming a conflict is half the job: the asset still has to be fixable. A review
      // that stops at "these two disagree" leaves the writer exactly where it was.
      out.push("critic_no_revision: المخرج سمّى تعارض ومفيش فيه «معدّل: …» — المراجعة لازم ترجّع النسخة المعدّلة بالحرف.");
    }
  }

  // A distribution line says where it goes and when in the journey it is read. A line
  // with neither is a sentence looking for a channel, and it used to be stored as done.
  if (DISTRIBUTION_AGENTS.has(String(agentKey))) {
    const rows = output.recommendations.filter((r) => String(r).trim());
    // The rule is that the line names its channel and its journey stage. Two brackets or one
    // bracket holding both are the same answer to that rule, and a model that writes the
    // second shape is not wrong — it used to be rejected for the shape of its brackets.
    const taggedLine = (line: string) => {
      const text = String(line);
      const both = /\[قناة:/.test(text) && /\[رحلة:/.test(text);
      const combined = /\[[^\]]*قناة:[^\]]*رحلة:[^\]]*\]/.test(text) || /\[[^\]]*رحلة:[^\]]*قناة:[^\]]*\]/.test(text);
      return both || combined;
    };
    const untagged = rows.filter((r) => !taggedLine(r));
    if (!rows.length) out.push("distribution_empty: المرحلة دي لازم تطلع أسطر موزعة على القنوات.");
    else if (untagged.length) out.push(`distribution_not_tagged: ${untagged.length} سطر من ${rows.length} مش فيه [قناة: …] و[رحلة: …] — «${String(untagged[0]).slice(0, 60)}»`);
  }

  // Stage 12: the audience's language is quoted speech, not a description of it. A list of
  // adjectives passes a judge and is useless in an ad, so it fails the contract instead.
  if (agentKey === "agent_11") {
    for (const field of ["audience.language", "audience.vocabulary"]) {
      const value = updateValue(field);
      if (value === undefined) continue;
      const segments = String(value ?? "").split(/[·•\n]+/).map((t) => t.trim()).filter(Boolean);
      const notQuoted = segments.filter((t) => !/^[«"“].+[»"”]$/.test(t));
      if (segments.length === 0) out.push(`audience_language_empty: ${field} مفيش فيه ولا جملة.`);
      else if (notQuoted.length) out.push(`audience_language_not_a_quote: ${notQuoted.length} سطر في ${field} مش جملة عميل بين تنصيصين (${notQuoted.slice(0, 2).join(" · ")})`);
    }
  }

  // Stage 14 also builds the hook library the video stage reads by id. Without it that stage has
  // nothing to cite and invents a hook — which is exactly what it is told not to do.
  if (agentKey === "agent_14") {
    const hooks = output.recommendations.filter((r) => /H-\d{2}/.test(String(r)) && columns(String(r)) >= 4);
    if (hooks.length < 3) out.push(`hook_library_missing: ${hooks.length} هوك مرقّم — المكتبة لازم ٣ على الأقل بالشكل H-NN ← النص ← النوع ← ليه بيوقف السكرول.`);
  }

  // The messaging strategist's four deliverables. The spec names a tagline, a CTA library and an
  // FAQ beside the core message; the stage wrote the core message and stopped, so three named
  // outputs existed in the spec and nowhere in the run. Each is checked by the shape a reader can
  // act on (how many, how long, how many cells), never by its wording.
  if (agentKey === "agent_11") {
    const linesOf = (value: unknown): string[] => {
      if (Array.isArray(value)) return value.map((row) => String(row ?? "").trim()).filter(Boolean);
      return String(value ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    };
    const tagline = String(updateValue("messaging.tagline") ?? "").trim();
    const ctas = linesOf(updateValue("messaging.cta_library"));
    const faq = linesOf(updateValue("messaging.faq"));

    if (!tagline) out.push("tagline_missing: مفيش messaging.tagline — الشعار سطر واحد بيقعد في دماغ العميل، والمرحلة دي مسؤولة عنه.");
    else {
      const words = tagline.split(/\s+/).filter(Boolean);
      if (words.length > 8) out.push(`tagline_too_long: ${words.length} كلمة والحد ٨ — الشعار اللي محتاج شرح مش شعار.`);
    }
    if (ctas.length < 6) out.push(`cta_library_short: ${ctas.length} نداء — المكتبة لازم ٦ على الأقل، والمرحلة دي اللي بتبنيها.`);
    else {
      const thin = ctas.filter((row) => columns(row) < 3);
      if (thin.length) out.push(`cta_row_incomplete: ${thin.length} نداء مفيهوش القناة ومرحلة الوعي (${String(thin[0]).slice(0, 60)})`);
    }
    if (faq.length < 5) out.push(`faq_short: ${faq.length} سؤال — لازم ٥ على الأقل، وإلا الاعتراضات مش مغطاة.`);
    else {
      const thin = faq.filter((row) => columns(row) < 2);
      if (thin.length) out.push(`faq_row_incomplete: ${thin.length} سؤال من غير رد (${String(thin[0]).slice(0, 60)})`);
    }
  }

  // Stage 14: one message a team can repeat, in the audience's own words.
  if (agentKey === "agent_13") {
    const core = String(updateValue("messaging.core_message") ?? "").trim();
    if (core) {
      const words = core.split(/\s+/).filter(Boolean);
      if (words.length > 15) out.push(`core_message_too_long: ${words.length} كلمة والحد ١٥.`);
      const audienceWords = new Set([
        ...valueTokens(updateValue("audience.language")),
        ...valueTokens(brainValue("audience.language")),
      ]);
      const stems = new Set([...audienceWords].map(stemToken));
      // The word counts if a reader hears the audience in it: the same token, or the same word
      // with the article the quote carried and the copy left out.
      const usesAudience = words.some((w) => {
        const token = normalizeValue(w);
        return token.length > 1 && (audienceWords.has(token) || stems.has(stemToken(token)));
      });
      if (!usesAudience) out.push("core_message_not_in_audience_words: الرسالة الأساسية مفيهاش ولا كلمة من audience.language.");
    }
  }

  // The creative matrix and the copy table are tables. A paragraph is not a table, and a
  // model that writes one loses every row. Two shapes are accepted: cells separated with "|",
  // or the older "←". A JSON object anywhere in the row is refused: it is the machine's shape
  // inside a text field, the judge caps it at 4, and a person cannot read the table afterwards.
  if (agentKey === "agent_14" || agentKey === "agent_15") {
    const need = agentKey === "agent_14" ? 3 : 6;
    const rows = output.recommendations.filter((r) => String(r).trim());
    const jsonRow = (line: string): boolean => /\{[^{}]*"[^"]+"\s*:/.test(String(line));
    const columnsIn = (line: string): number => {
      const text = String(line).trim();
      if (jsonRow(text)) return 0;
      // The row's own tags carry separators too ([قناة: إنستجرام | رحلة: واعي]), so the tags are
      // taken out before the row's cells are counted.
      const bare = text.replace(/\[[^\]]*\]/g, " ");
      const pipes = (bare.match(/\|/g) ?? []).length;
      if (pipes > 0) return pipes + 1;
      return (bare.match(/←/g) ?? []).length + 1;
    };
    const bad = rows.filter((r) => columnsIn(r) < need + 1);
    if (!rows.length) out.push(`missing_table_rows: المرحلة دي لازم تطلع جدول في recommendations.`);
    else if (bad.length) {
      // The first bad row is quoted back: a retry that is told «5 rows are wrong» guesses, and a
      // retry that sees its own row knows what to rewrite.
      const first = String(bad[0]).trim();
      // The cells are named in the refusal: a retry that is told «7 cells» counts, a retry that
      // is told which cells writes them. This is the one place the model learns the columns.
      const cells = agentKey === "agent_15" ? "الهوك | الجسم | الدليل | الطلب | القناة | الرحلة | الشكل" : "أربع خانات مفصولة بـ«|»";
      const why = jsonRow(first) ? "سطر فيه JSON — اكتب الخانات مفصولة بـ«|»" : `${columnsIn(first) - 1} خانة بدل ${need + 1}`;
      out.push(`table_rows_incomplete: ${bad.length} سطر مش فيه ${need + 1} خانات مفصولة بـ«|» (${why}). الشكل المطلوب: ${cells} — السطر الأول: ${first.slice(0, 80)}`);
    }
  }

  // Stages 12 and 17: the banned words are the brand's, set by the stage before them.
  // Producing one is not a style issue, it is the one rule those stages must not break.
  if (agentKey === "agent_11" || agentKey === "agent_15") {
    const bannedRaw = brainValue("messaging.banned_words") ?? brainValue("messaging.voice_guardrails");
    const banned = (Array.isArray(bannedRaw) ? bannedRaw : String(bannedRaw ?? "").split(/[·•,\n]+/))
      .map((w) => normalizeValue(w))
      .filter((w) => w.length > 1);
    if (banned.length) {
      const produced = [
        ...updates.map((u) => normalizeValue(u?.value)),
        normalizeValue(output.summary),
        ...output.recommendations.map((r) => normalizeValue(r)),
      ].join(" \n ");
      const hit = banned.filter((w) => produced.includes(w));
      if (hit.length) out.push(`forbidden_word_used: ${hit.slice(0, 3).join(" · ")} — الكلمة دي ممنوعة في البراند برين (المرحلة 11).`);
    }
  }

  // Stage 21: a lifecycle message with no exit rule keeps messaging a customer forever.
  if (agentKey === "agent_19") {
    const rows = output.recommendations.filter((r) => String(r).trim());
    const noExit = rows.filter((r) => (String(r).match(/←/g) ?? []).length < 5);
    if (!rows.length) out.push("missing_flows: المرحلة دي لازم تطلع تدفقات في recommendations.");
    else if (noExit.length) out.push(`flow_without_exit: ${noExit.length} تدفق مش فيه شرط خروج (الخانة السادسة) — ${String(noExit[0]).slice(0, 50)}.`);
  }

  // Stage 20: an analyst's recommendation is a decision. Four columns or it is a wish, and a
  // list of "we need more data" is not an answer — the prompt forbids both, so the check does.
  if (agentKey === "agent_20") {
    const rows = output.recommendations.filter((r) => String(r).trim());
    const short = rows.filter((r) => (String(r).match(/←/g) ?? []).length < 3);
    if (!rows.length) out.push("analysis_no_recommendations: المرحلة دي لازم تقترح أفعال في recommendations.");
    else if (short.length) out.push(`analysis_row_incomplete: ${short.length} سطر من ${rows.length} مش فيه ٤ خانات (الفعل ← الرقم ← الأثر ← إمتى نحكم) — ${String(short[0]).slice(0, 60)}`);
    const dataOnly = rows.length > 0 && rows.every((r) => /(نجمع|نحتاج|محتاجين|جمع)\s*(بيانات|أرقام)/.test(String(r)));
    if (dataOnly) out.push("analysis_data_request_only: كل التوصيات «نجمع بيانات» — دي مش توصية، دي تأجيل.");
  }

  // Stage 21: a landing page may not invent a number. Price, delivery, guarantee and
  // discount all come from the brand brain, and a number that is not there is a lie.
  if (agentKey === "agent_19") {
    const copyFields = ["offers.page_copy", "offers.guarantees", "offers.objection_handling"];
    const copyNumbers = new Set<string>();
    for (const field of copyFields) {
      for (const n of normalizeValue(updateValue(field)).match(/\d+/g) ?? []) copyNumbers.add(n);
    }
    const brainNumbers = new Set<string>();
    for (const f of brandBrain) for (const n of normalizeValue(f.value).match(/\d+/g) ?? []) brainNumbers.add(n);
    const invented = [...copyNumbers].filter((n) => !brainNumbers.has(n));
    if (invented.length) out.push(`number_not_in_brand_brain: ${invented.slice(0, 4).join(" · ")} — أي رقم في الصفحة لازم يكون موجود في البراند برين.`);
  }

  // ---- one shape per stage, from the order each stage was given ----

  const lines = output.recommendations.filter((r) => String(r).trim());
  const prose = [output.summary, output.business_goal, output.reasoning, ...lines].join(" \n ");

  // Stage 8: research is evidence or a named gap. A stage that produces neither produced
  // nothing — the rule is that it must not be empty, not that it must reach some quota of
  // items, which the roster never asked for and a short honest answer would fail.
  if (agentKey === "agent_8") {
    const evidence = (output.facts?.length ?? 0) + (output.missing_information?.length ?? 0);
    if (evidence === 0) out.push("research_empty: مفيش ولا حقيقة بمصدر ولا معلومة ناقصة — ده مخرج فاضي.");
  }

  // Stage 9: the audience stage writes the audience. Anything else is another stage's job.
  if (agentKey === "agent_9") {
    const audience = updates.filter((u) => String(u?.field ?? "").startsWith("audience.") && String(u?.value ?? "").trim());
    if (!audience.length) out.push("audience_missing: مفيش ولا تحديث audience.* — المرحلة دي وظيفتها الجمهور.");
  }

  // Stage 10: three positions, one recommendation, and the tradeoff written down.
  if (agentKey === "agent_10") {
    for (const word of ["محافظ", "متوازن", "هجومي"]) {
      if (!prose.includes(word)) out.push(`positions_not_three: التموضع «${word}» مش موجود — لازم التلاتة معروضين.`);
    }
    if (!/مقايضة/.test(prose)) out.push("no_tradeoff: مفيش ذكر للمقايضة — إيه اللي بنتنازل عنه عشان نملك التموضع.");
  }

  // Stage 12: the matrix is channel × journey, so a line with neither is not a matrix row.
  if (agentKey === "agent_12") {
    // A row that names its channel and journey has done its job, whether it wrote them as tags
    // ([قناة: …]) or as plain cells (قناة: … | رحلة: …). The brackets are a style; the two facts are
    // the requirement, and stage 12 wrote them in the second form and was refused for it.
    const tagged = (l: string): boolean => /قناة\s*:/.test(l) && /رحلة\s*:/.test(l);
    const untagged = lines.filter((l) => !tagged(String(l)));
    if (!lines.length) out.push("matrix_empty: مصفوفة التواصل لازم تطلع أسطر.");
    else if (untagged.length) out.push(`matrix_not_tagged: ${untagged.length} سطر من ${lines.length} من غير [قناة: …] و[رحلة: …].`);
  }

  // Stage 17: a landing page for this market without the cash-on-delivery section is not sellable.
  if (agentKey === "agent_17" && !/الدفع عند الاستلام/.test(prose)) {
    out.push("no_cod_section: قسم «الدفع عند الاستلام» مش موجود — إلزامي في السوق ده.");
  }

  // Stage 18: the objection library is the point of the sales playbook.
  if (agentKey === "agent_18") {
    const library = [/غالي/, /وقت/, /أهل/, /مهتم/, /واثق/, /الشحن/, /الجودة/, /منافس/];
    const covered = library.filter((r) => r.test(prose)).length;
    if (covered < 4) out.push(`objections_thin: ${covered} اعتراضات من المكتبة الإلزامية (المطلوب ٤ على الأقل).`);
    if (!/الدفع عند الاستلام/.test(prose)) out.push("no_cod_script: سكربت تأكيد الدفع عند الاستلام مش موجود.");
  }

  // Stage 21: the QA officer returns a verdict and never a score — scoring is the judge's job.
  if (agentKey === "agent_21") {
    if (!HAS_VERDICT.test(prose)) out.push("qa_no_verdict: لازم «مفيش تعارض» أو تعارضات مسمّاة — وصف الدور مش نتيجة.");
    if (/\d+\s*\/\s*10/.test(prose)) out.push("qa_scored_an_asset: ممنوع درجة من ١٠ لأي أصل — الدرجات مش شغل الـQA.");
  }

  // Stages 22, 23, 25 and 27: every line is a row with a fixed number of columns.
  const rowsByStage: Record<string, { need: number; code: string; what: string }> = {
    agent_22: { need: 4, code: "growth_row_incomplete", what: "التغيير ← الدليل ← المقياس ← عتبة النجاح" },
    agent_23: { need: 3, code: "director_row_incomplete", what: "البند ← القرار ← السبب" },
    agent_25: { need: 3, code: "workflow_row_incomplete", what: "المرحلة ← الاعتمادية ← المخرج" },
    agent_27: { need: 3, code: "offer_row_incomplete", what: "البند ← القيمة ← المصدر أو الثقة" },
  };
  const rowRule = agentKey ? rowsByStage[agentKey] : undefined;
  if (rowRule) {
    const short = lines.filter((l) => columns(String(l)) < rowRule.need);
    if (!lines.length) out.push(`${rowRule.code}: المرحلة دي لازم تطلع جدول في recommendations.`);
    else if (short.length) out.push(`${rowRule.code}: ${short.length} سطر من ${lines.length} أقل من ${rowRule.need} خانات (${rowRule.what}) — «${String(short[0]).slice(0, 60)}»`);
  }

  // Stage 24 is the brand's limits: what may be said and what may not, in a voice an editor can
  // enforce. The prompt in the database is the Brand Strategy Agent — the roster calls it
  // something else, and the agent that actually runs wins (docs/verify/prompts-vs-orders.md).
  if (agentKey === "agent_24") {
    const limits = updates.filter((u) => ["strategy.do_dont", "messaging.voice_guardrails"].includes(String(u?.field)) && String(u?.value ?? "").trim());
    if (!limits.length) out.push("brand_limits_missing: مفيش strategy.do_dont ولا messaging.voice_guardrails — المرحلة دي وظيفتها الحدود.");
    const guardrails = updates.find((u) => String(u?.field) === "messaging.voice_guardrails");
    if (guardrails && !/ممنوع/.test(String(guardrails.value ?? ""))) {
      out.push("guardrails_without_banned_words: الـguardrails مفيش فيها كلمات ممنوعة — قاعدة مش قابلة للتنفيذ.");
    }
  }

  // Stage 25 is a short-form video script: scenes on a clock, a hook from the library, one CTA.
  if (agentKey === "agent_25") {
    const scriptRows = lines.filter((l) => columns(String(l)) < 4);
    if (!lines.length) out.push("script_missing: مرحلة السكريبت لازم تطلع مشاهد في recommendations.");
    else if (scriptRows.length) out.push(`script_row_incomplete: ${scriptRows.length} سطر من ${lines.length} مش فيه ٤ خانات (المشهد ← الثانية ← النص على الشاشة ← التعليق الصوتي).`);
    if (!/ثانية|ثواني|٠–٣/.test(prose)) out.push("script_without_timing: مفيش توقيت بالثواني — السكريبت مش قابل للتصوير.");
      if (!/H-\d{2}/.test(prose)) out.push("script_without_hook: مفيش هوك برقم من المكتبة (H-NN) — الهوك المخترع مرفوض.");
  }

  // Stage 27: the offer's numbers come from the brand brain, exactly like the landing page's.
  if (agentKey === "agent_27") {
    const brainNumbers = new Set<string>();
    for (const f of brandBrain) for (const n of normalizeValue(f.value).match(/\d+/g) ?? []) brainNumbers.add(n);
    const offerNumbers = new Set<string>();
    for (const f of ["offers.offers", "offers.bundles", "offers.pricing_rules", "offers.bonuses"]) {
      for (const n of normalizeValue(updateValue(f)).match(/\d+/g) ?? []) offerNumbers.add(n);
    }
    const invented = [...offerNumbers].filter((n) => !brainNumbers.has(n));
    if (invented.length) out.push(`number_not_in_brand_brain: ${invented.slice(0, 4).join(" · ")} — أي رقم في العرض لازم يكون في البراند برين.`);
  }

  return out;
}

/**
 * Everything a stage's answer has to satisfy: its own contract, and the rules that only hold
 * across the chain (the brand's banned words everywhere, no line reused across two stages).
 */
export function allViolations(
  agentKey: string | undefined,
  output: AgentOutput,
  brandBrain: Array<{ field: string; value: unknown }> = [],
  prior: PriorOutput[] = [],
): string[] {
  return [...stageViolations(agentKey, output, brandBrain), ...crossStageViolations(agentKey, output, prior, brandBrain)];
}

/**
 * One model call, recorded as it happens. A token count the provider did not return is
 * null, never 0: "we were not told" and "it cost nothing" are different facts.
 */
export type StageCall = {
  kind: "writer" | "judge" | "repair";
  round: number;
  model: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  durationMs: number | null;
  outcome: "ok" | "parse_error" | "http_error";
  errorText: string | null;
  /**
   * الرد الخام اللي رجع من الموديل، مش ملخّصه.
   *
   * «المخرج ناقص ١٣ حقل» جملة عن رد محدش شافه: مش عارفين هل الرد كان كائن صغير، ولا رجع فاضي، ولا
   * الـparse رجّع `{}` من نص مش JSON. التشخيص من غير الرد نفسه تخمين، وده اللي وقّف `agent_11` ساعتين.
   */
  rawText: string | null;
  /** طول الرد قبل القص — أطول من `rawText` معناها إنه اتقص، والفرق هو اللي ضاع. */
  rawChars: number | null;
};

/**
 * أطول رد بيتحفظ كامل؛ الأطول بيتحفظ طرفيه (١٠ آلاف من الأول + ١٠ آلاف من الآخر = ٢٠ ألف).
 *
 * ٢٠ ألف حرف بيغطي أغلب ردود المراحل كاملة: سقف المرحلة ٨١٩٢ توكن، والنص العربي أقرب لـ٢٫٥ حرف
 * للتوكن. اللي أطول من كده بيتحفظ طرفيه — والقطع بيبان في الآخر (سقف التوكنز) أو في الأول (سور كود)،
 * فالاتنين محفوظين. التخزين رخيص، والتشخيص من غير الرد كله تخمين.
 */
export const RAW_KEEP_CHARS = 10000;

/**
 * الرد زي ما رجع، أو طرفيه لو أطول من الحد.
 *
 * القطع بيبان في الآخر عادةً (سقف التوكنز)، وبيبان في الأول لما الموديل يفتح بسور كود أو شرح —
 * فالطرفين الاتنين بيتحفظوا. الطول الأصلي بيتسجل في كل الحالات.
 */
export function rawOf(text: string | null | undefined): { rawText: string | null; rawChars: number | null } {
  if (typeof text !== "string") return { rawText: null, rawChars: null };
  const chars = text.length;
  if (chars <= RAW_KEEP_CHARS * 2) return { rawText: text, rawChars: chars };
  return { rawText: `${text.slice(0, RAW_KEEP_CHARS)}\n…\n${text.slice(-RAW_KEEP_CHARS)}`, rawChars: chars };
}

function tokenOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export type StageResult =
  | { status: "done"; output: AgentOutput; judge: JudgeVerdict; tokensIn: number; tokensOut: number; provider: string; calls?: StageCall[]; toolDecisions?: ToolDecision[] }
  | { status: "needs_retry"; reason: "invalid_output" | "quality_gate" | "self_score_floor"; errors: string[]; raw: string; percent?: number | null; judge?: JudgeVerdict; output?: AgentOutput; tokensIn: number; tokensOut: number; calls?: StageCall[] }
  | { status: "failed"; reason: "no_model_key" | "daily_limit_reached" | "org_budget_exceeded" | "quota_exhausted" | "provider_quota" | "model_error" | "unparseable" | "judge_error"; error: string; tokensIn: number; tokensOut: number; calls?: StageCall[] };

/**
 * The model's own score is not a gate — it is unstable, and a writer marking itself low is not
 * proof the work is bad. But it is a signal, and silence about it is what let a stage pass at
 * 4/10 while nobody noticed the judge was never recording a verdict at all. Below the floor the
 * stage keeps its text and is flagged for a human, even when an independent judge passed it.
 * It never fails on its own.
 */
export const SELF_SCORE_FLOOR = 6;

export function selfScoreFloor(output: AgentOutput): string | null {
  // الغياب مش صفر: حقل فاضي أو نص مش رقم = «مش متقيّم»، ومفيش أرضية على تقييم مش موجود.
  const score = selfScoreOf(output);
  if (score === null || score >= SELF_SCORE_FLOOR) return null;
  return `self_score_floor: الموديل قيّم شغله ${score}/10 والأرضية ${SELF_SCORE_FLOOR} — المرحلة تتعلم للمراجعة ومش بتعدّي done.`;
}

/** The contract instructions appended to every call. Never part of the prompt text itself. */
/**
 * The copy stages write for a channel, so the brand's voice is part of their order: Egyptian,
 * not فصحى. It is a rule in the prompt and a check in the code, because the model wrote
 * «اكتشفي» and «خلي إطلالتك» while being told the brand speaks Egyptian in general terms.
 */
const COPY_STAGES = new Set(["agent_15", "agent_16", "agent_17", "agent_18", "agent_19", "agent_20"]);

const COPY_VOICE_RULES = [
  "قواعد الكوبي — دي على كل مرحلة بتكتب نص لجمهور:",
  "- الكوبي كله بالعامية المصرية اللي بنتكلم بها، مش بالفصحى.",
  // The list the checker enforces, verbatim: a prompt that names fewer words than the gate refuses
  // is a prompt that sends the model into a retry it cannot win.
  `- ممنوع: ${MSA_MARKERS.join(" · ")}.`,
  "- استخدم: خدي · اطلبي · بتدوري · دلوقتي · شوف · جرب · تعإلى · معاك · ليك.",
  "- كل حقل نصي نص عادي جاهز للقراءة: ممنوع تحط كائن JSON جوه recommendations أو body.",
  "- الإعلان يتكتب سطر تحت سطر (هوك / جسم / دليل / طلب)، مش كائن مفاتيح.",
  // One shape, said once. This line used to ask for a JSON object per row while the shared table
  // rule asked for cells separated by «|», so the stage obeyed one and failed the other run by run.
  "- كل توصية سطر واحد: سبع خانات مفصولة بـ«|» بالترتيب (الهوك | الجسم | الدليل | الطلب | القناة | الرحلة | الشكل)، وبعده الوسوم [قناة: …] [رحلة: …].",
  "- مثال سطر كامل: بتدوري على هدية؟ | ساعة T Ultra بـ٦٩٩ بدل ١٣٠٠ | ضمان سنة واستبدال ١٤ يوم | اطلبيها دلوقتي | ميتا | واعي بالحل | إعلان قصير [قناة: ميتا] [رحلة: واعي بالحل]",
];

/**
 * Every check a parsed answer has to pass, in one list. The artefact rules sit beside the shape
 * rules on purpose: an answer can be a valid object with the right voice and still be a summary of
 * the work instead of the work, and that is the failure the merchant pays for.
 */
export function stageErrors(
  agentKey: string,
  output: AgentOutput,
  brandBrain: StageInput["brandBrain"],
  priorOutputs: StageInput["priorOutputs"] = [],
): string[] {
  const known = new Set(skillsForStage(agentKey).map((skill) => skill.id));
  return [
    ...allViolations(agentKey, output, brandBrain, priorOutputs),
    ...textQualityErrors(agentKey, output),
    ...sourceQualityErrors(output),
    ...frameworkChoiceErrors(output),
    ...artefactErrors(agentKey, (output.recommendations ?? []).map((row) => String(row ?? ""))),
    ...duplicateErrors(agentKey, (output.recommendations ?? []).map((row) => String(row ?? ""))),
    ...duplicateAngleTagErrors(agentKey, (output.recommendations ?? []).map((row) => String(row ?? ""))),
    // What a person reads as the deliverable: the summary and the records. reasoning is the stage
    // thinking out loud, and a stage that says «تم تحليل البيانات» there is narrating its own work,
    // not passing a description off as the artefact — refusing it stopped stage 8 three times and
    // the chain never reached the copy stage.
    ...announcementErrors([
      ["summary", output.summary],
      ["business_goal", output.business_goal],
    ]),
    ...skillsUsedErrors(output.skills_used, (id) => known.has(id)),
  ];
}

/**
 * How many records this stage owes, said in the prompt. A quota that lives only in the check is a
 * trap: the model writes a paragraph, the check refuses it, and the retry has to guess the number.
 */
export function artefactInstruction(agentKey: string): string[] {
  const quota = ARTEFACT_QUOTA[agentKey];
  if (!quota) return [];
  return [
    "المرحلة دي بتسلّم أرتيفاكت، مش وصف ليه:",
    `- ${quota.min} ${quota.unit} على الأقل في recommendations — كل سطر ${quota.cells} خانات مفصولة بـ«|».`,
    "- سطر بوصف زي «تم كتابة الإعلانات» مرفوض: العدد بيتعدّ، والوصف مش سطر.",
    "- وممنوع تبدأ summary أو business_goal بـ«تم / فيما يلي / سيتم». ابدأ بالمخرج نفسه: «المصفوفة فيها ٢٠ خانة…» مش «تم إعداد المصفوفة».",
    "- كل رقم أو ادعاء جوه أي سطر لازم يكون موجود في البراند برين أو في مخرج مرحلة سابقة، وإلا يتحط في missing_information.",
  ];
}

/**
 * Which ids the stage may cite. A stage told only «say which skills you used» invents plausible
 * ones — the first run after the rule shipped answered SKILL_ORCHESTRATE, which the library has
 * never had. The ids it may cite are named here, and nowhere else.
 */
export function skillsUsedInstruction(agentKey: string): string[] {
  const ids = skillsForStage(agentKey).map((skill) => skill.id);
  if (!ids.length) return [];
  return [
    `skills_used: مصفوفة ids من دول بالحرف — ${ids.join(" · ")}. ممنوع تخترع id مش في القايمة، ومخرج من غيرها مرفوض.`,
  ];
}

/**
 * Room for a full artefact. Twenty copy rows with seven cells each, tagged, is several thousand
 * tokens; the provider default of 2048 truncated the object mid-string, and a truncated object
 * reads as a model that cannot produce JSON.
 */
export const STAGE_MAX_TOKENS = 8192;

/** The ids the stage was actually given, in the order the prompt lists them. */
function skillIdsOf(input: StageInput): string[] {
  return skillsFor(input).map((entry) => entry.skill.id);
}

/**
 * The skill load is the code's fact, not the model's echo. It is attached to every parsed object —
 * first answer and repair answer alike — before any check reads it, because a repair answer that
 * omitted the list was refused for a fact the code already knew.
 */
function withLoadedSkills(parsed: unknown, input: StageInput): unknown {
  if (parsed === null || typeof parsed !== "object") return parsed;
  const current = parsed as AgentOutput;
  if (Array.isArray(current.skills_used) && current.skills_used.length > 0) return parsed;
  const loaded = skillIdsOf(input);
  return loaded.length ? { ...current, skills_used: loaded } : parsed;
}

/**
 * الحقول اللي جواها ليستة، وحدها الأدنى، وشكل السطر — في مكان واحد لكل وكيل.
 *
 * الحارس بيقيس العدد، والتعليمة بتطلب العدد، والموديل بيكتب واحد. الطلب بعدد العناصر الناقصة هو اللي
 * بيفرق: «كمّل» بترجّع واحد تاني، و«اكتب ٥ نداءات» بترجّع ٥.
 */
export const LIST_QUOTAS: Record<string, Array<{ field: string; min: number; unit: string; shape: string }>> = {
  agent_11: [
    { field: "messaging.cta_library", min: 6, unit: "نداء", shape: "نص النداء ← القناة ← مرحلة الوعي" },
    { field: "messaging.faq", min: 5, unit: "سؤال", shape: "السؤال ← الرد" },
  ],
};

/**
 * حقول مفردة البوابة بتطلبها والموديل بيسيبها.
 *
 * الشعار بالذات اتجرّب عليه تلات حاجات: طلبه في البرومبت (الموديل سابه)، و«صلّح الناقص» (رجّع ٤٣٥ حرف
 * كلام عن اللي عمله)، والحد الأدنى (رجّع نثر تاني). اللي بيشتغل هو اللي بيشتغل في القوايم: **نداء واحد
 * بيسأل عن الحقل ده بس، بحدوده وبشكله**. لو رجع كلام مش حقل، بنقف بسبب مكتوب بدل ما نعيد.
 */
export const SCALAR_TOP_UPS: Record<string, Array<{ field: string; ask: string; maxWords?: number }>> = {
  agent_11: [
    {
      field: "messaging.tagline",
      ask: [
        "اكتب شعار واحد بس للمنتج اللي في البراند برين.",
        "سطر واحد، ٨ كلمات أو أقل.",
        "من غير شرح، ومن غير ترقيم، ومن غير علامات تنصيص، ومن غير أي كلام قبله أو بعده.",
        "وممنوع أي رقم مش مكتوب في البراند برين.",
      ].join("\n"),
      maxWords: 8,
    },
  ],
};

/** سطور قيمة حقل ليستة داخل `brand_brain_updates`. */
export function listValueOf(output: unknown, field: string): string[] {
  const updates = (output as { brand_brain_updates?: Array<{ field?: unknown; value?: unknown }> } | null)?.brand_brain_updates ?? [];
  const row = updates.find((update) => String(update?.field ?? "") === field);
  const value = row?.value;
  if (Array.isArray(value)) return value.map((line) => String(line ?? "").trim()).filter(Boolean);
  return String(value ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

/** قيمة حقل مفرد جوه `brand_brain_updates` — الشعار مثلًا. */
export function scalarValueOf(output: unknown, field: string): string {
  const updates = (output as { brand_brain_updates?: Array<{ field?: unknown; value?: unknown }> } | null)?.brand_brain_updates ?? [];
  const row = updates.find((update) => String(update?.field ?? "") === field);
  const value = row?.value;
  return Array.isArray(value) ? value.map((line) => String(line ?? "")).join(" ").trim() : String(value ?? "").trim();
}

/** بيكتب قيمة مفردة في نفس الحقل، وبيضيف الحقل لو الموديل ماكتبهوش خالص. */
export function withScalarValue(output: unknown, field: string, value: string): unknown {
  const object = output as { brand_brain_updates?: Array<{ field?: unknown; value?: unknown }> } | null;
  if (!object || typeof object !== "object") return output;
  const updates = Array.isArray(object.brand_brain_updates) ? [...object.brand_brain_updates] : [];
  const at = updates.findIndex((update) => String(update?.field ?? "") === field);
  const row = { field, value, tag: "INFERENCE", source: "المرحلة اللي بتبني الحقل ده" };
  if (at >= 0) updates[at] = { ...updates[at], value };
  else updates.push(row);
  return { ...object, brand_brain_updates: updates };
}

/** بيكتب السطور في نفس الحقل، وبيضيف الحقل لو الموديل ماكتبهوش خالص. */
export function withListValue(output: unknown, field: string, lines: string[]): unknown {
  const object = output as { brand_brain_updates?: Array<{ field?: unknown; value?: unknown }> } | null;
  if (!object || typeof object !== "object") return output;
  const updates = Array.isArray(object.brand_brain_updates) ? [...object.brand_brain_updates] : [];
  const at = updates.findIndex((update) => String(update?.field ?? "") === field);
  const row = { field, value: lines.join("\n"), tag: "INFERENCE", source: "المرحلة اللي بتبني الحقل ده" };
  if (at >= 0) updates[at] = { ...updates[at], value: lines.join("\n") };
  else updates.push(row);
  return { ...object, brand_brain_updates: updates };
}

/** السطور من رد نصي: من غير أسوار، ومن غير ترقيم، ومن غير علامات تنصيص حوالين السطر. */
export function linesFromText(text: string): string[] {
  return String(text ?? "")
    .replace(/```[a-z]*/gi, " ")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*\u2022]\s*/, "").replace(/^\s*\d+[.)]\s*/, "").replace(/^["'«]|["'»]$/g, "").trim())
    .filter((line) => line.length > 1);
}

export function contractInstruction(agentKey?: string): string {
  return [
    "Output ONE JSON object and nothing else. No prose before or after it, no ``` fences.",
    // مفتاح واحد من غير تنصيص (`confidence: 100`) كسر رد كامل ٣,٢١٢ حرف في جولة التصحيح، مرتين في
    // وكيلين. السطر ده صريح لأن الموديل بيكتب الشكل اللي شافه، مش اللي اتقال له.
    "كل مفتاح بين علامتي تنصيص، من غير استثناء: \"confidence\": 100 مش confidence: 100. وممنوع فاصلة زايدة قبل قوس الإغلاق.",
    "The object has exactly these keys, all present:",
    OUTPUT_FIELDS.join(", "),
    "",
    "Types, exactly:",
    "- summary, business_goal, reasoning: strings, never empty.",
    "- frameworks_used, missing_information, recommendations: arrays of strings.",
    "- facts: array of {text, tag: \"FACT\", source (non-empty string), confidence: 0-100}.",
    "- assumptions: array of {text, tag: \"ASSUMPTION\", source, confidence: 0-100}.",
    "- confidence: integer 0-100.",
    "- quality_score: integer 0-10.",
    "- next_agent: string.",
    "- brand_brain_updates: array of {field, value, tag, source}.",
    "- sources: array of {url, title}.",
    "",
    // الرد بيتقطع عند سقف التوكنز، واللي بيضيع هو آخر الكائن. الحقول الإلزامية النصية لازم تبقى في الأول
    // عشان القطع ياخد القوايم مش الحقول اللي بدونها المرحلة بتترفض.
    "اكتب الحقول الإلزامية النصية (summary, business_goal, reasoning) الأول وقبل أي قائمة — لو الرد اتقطع، اللي يضيع يبقى قائمة مش حقل إلزامي.",
    // `brand_brain_updates` كان في آخر الكائن، فالقطع بياخده — والبوابة بتقيس عليه (`messaging.tagline` في
    // agent_11 مثلًا) فالمخرج بيترفض والمرحلة بتعيد الشغل كله. كتابته بدري بتحفظ اللي المراحل اللي بعده
    // بتقراه.
    "اكتب brand_brain_updates بعدهم مباشرة وقبل القوايم الطويلة (facts, recommendations, sources) — الحقول اللي المراحل اللي بعدك بتقراها ماتضيعش في القطع.",
    "A claim with no source is ASSUMPTION or MISSING, never FACT.",
    "Optional but expected: self_critique — an object answering the seven questions in words:",
    "understood, frameworks, evidence, hallucination, brand_voice, business_goal, alternative.",
    "Answer what you checked, not a bare yes. A question you leave out is reported as missing.",
    "Optional: links — array of {from, to, relation, why} between marketing entities you actually",
    "related in this answer (brand, audience, problem, desire, objection, offer, product, competitor,",
    "hook, creative, campaign). relation is one of: targets, competes_with, supports, contradicts,",
    "depends_on, improves, generated_by, validated_by. Omit it rather than invent a relation.",
    "Do not invent numbers, reviews, competitors, prices or legal claims. Unknown stays MISSING.",
    "",
    "وسم المصدر إلزامي على كل جملة بتكتبها في summary و business_goal و reasoning و recommendations:",
    "- جملة جاية من البراند برين أو من بيانات المتجر تنتهي بـ [FACT: <مفتاح الحقل أو المصدر>].",
    "- جملة استنتجتها من حقائق موجودة تنتهي بـ [INFERENCE].",
    "- جملة مش متأكد منها تنتهي بـ [ASSUMPTION: <الثقة %>].",
    "- اللي مش معروف يتكتب «مش معروف» وينضاف في missing_information. ممنوع رقم أو جمهور أو عرض من عندك.",
    "جملة واحدة بلا وسم = مخرج ناقص، مش أسلوب.",
    "",
    "تلات قواعد على السلسلة كلها، مش على مرحلة واحدة:",
    // البوابة بترفض أي حقل بيبدأ بإعلان عن الشغل بدل الشغل نفسه، وأغلب تعليمات المراحل ماكانتش بتقول
    // الشكل ده — فمرحلة كانت بتعدّي ومرحلة كانت بتقع على نفس المخرج. القاعدة بتتقال هنا مرة واحدة لكل
    // مرحلة: أول كلمة في الحقل هي أول كلمة في المخرج. ده بيوصف الشكل، مش بيطلب إن المرحلة تعدّي.
    "- summary و business_goal و recommendations بتبدأ بالمخرج نفسه، مش بإعلان عنه: ممنوع تبدأ بـ«تم …» أو «فيما يلي» أو «سيتم» أو «هقوم بـ» أو «إليك» أو «جاري …». أول كلمة في الحقل هي أول كلمة في المخرج — الجمهور نفسه، الجملة نفسها، الاعتراض نفسه — مش «تم تحليل الجمهور» ولا «تم إعداد ثلاثة خيارات».",
    "- ممنوع تستخدم أي كلمة من messaging.banned_words في أي نص بتكتبه — القاعدة على كل مرحلة. (المحكّم والـQA بس هما اللي بيقتبسوا النص المخالف عشان يسمّوه.)",
    "- ممنوع تكرار سطر من مرحلة سابقة حرفيًا: نفس الرسالة على قناة تانية أو مرحلة رحلة تانية مرفوضة — كل مرحلة تقولها بطريقتها.",
    ...(frameworkReasonEnabled() ? [frameworkInstruction()] : []),
    // The library is its own switch: a stage can be told which frameworks exist without the reason
    // check being on, and vice versa.
    ...(frameworkLibraryInstruction() ? [frameworkLibraryInstruction()] : []),
    ...(agentKey && COPY_STAGES.has(agentKey) ? ["", ...COPY_VOICE_RULES] : []),
    ...(agentKey && ARTEFACT_QUOTA[agentKey] ? ["", ...artefactInstruction(agentKey)] : []),
    ...(agentKey ? skillsUsedInstruction(agentKey) : []),
    ...(agentKey && STAGE_CONTRACT[agentKey] ? ["", ...STAGE_CONTRACT[agentKey]] : []),
  ].join("\n");
}

/**
 * The skills this stage loads, picked from the stage's own context. Exported so the route writes the
 * same list to the log that the prompt carried: a load nobody can see is a load nobody can judge.
 */
export function skillsFor(input: StageInput): Picked[] {
  const context = [
    input.promptText,
    ...input.brandBrain.map((field) => `${field.field} ${String(field.value ?? "")}`),
  ].join(" ");
  return selectSkills(input.agentKey, context);
}

export function buildSystemPrompt(input: StageInput): string {
  const flagged = input.builtOnFlagged?.length
    ? [
        "",
        `تنبيه إلزامي: المخرج ده مبني على مراحل معلّمة للمراجعة (${input.builtOnFlagged.join(" · ")}).`,
        "لازم تقول ده صريح في reasoning، وتحط في assumptions إن أساس المرحلة دي نفسه محتاج مراجعة.",
      ].join("\n")
    : "";
  const tools = toolInstruction(toolsFor(input.toolGrants ?? []));
  const own = agentContractLines(input.agentContract).join("\n");
  const skills = skillsBlock(skillsFor(input));
  return [input.promptText.trim(), "", "---", contractInstruction(input.agentKey) + tools + own + flagged, skills]
    .filter(Boolean)
    .join("\n");
}

export function buildUserPrompt(input: StageInput): string {
  const brain = input.brandBrain.length
    ? input.brandBrain
        .map((f) => brainLine(f.field, f.tag, f.value, f.confidence))
        .join("\n")
    : "(البراند برين فاضي: كل حقل محتاجه هيظهر في missing_information)";
  const parts = [
    `المشروع: ${input.runId} · المرحلة ${input.stageNo} · الوكيل ${input.agentKey}`,
    "",
    "سياق البراند برين (المصدر الوحيد للحقيقة):",
    brain,
  ];

  if (input.ceoMemory && input.ceoMemory.length) {
    parts.push(
      "",
      "ذاكرة الإدارة (كل قرار لازم يتوافق معاها، وأي تعارض تقوله صريح):",
      ...input.ceoMemory.map((m) => `- ${m.kind}: ${m.statement}${m.metric ? ` · ${m.metric}${m.target !== null && m.target !== undefined ? ` = ${m.target}` : ""}` : ""}`),
    );
  }

  if (input.playbooks && input.playbooks.length) {
    parts.push(
      "",
      "قواعد الشركة المجرّبة (اتبعها زي ما هي، ومتناقضهاش من غير ما تقول السبب):",
      ...input.playbooks.map((b) => `- [${b.kind}] ${b.title}: ${b.body.slice(0, 400)}`),
    );
  }

  if (input.priorOutputs && input.priorOutputs.length) {
    // A stage is handed the earlier stage's records, not only its summary. The cap is stated in the
    // prompt rather than applied silently: a stage told «there are 40 rows, here are the first 30»
    // knows what it is missing, and one that is quietly truncated does not.
    const ROW_CAP = 40;
    const lines = input.priorOutputs.map((o) => {
      const body = o.body && o.body.trim() ? o.body.trim().slice(0, 800) : "(مفيش مخرج)";
      const rows = (o.recommendations ?? []).map((row) => String(row ?? "").trim()).filter(Boolean);
      const shown = rows.slice(0, ROW_CAP);
      const records = shown.length
        ? [
            "",
            `  سجلات المرحلة (${rows.length} إجمالي${rows.length > shown.length ? `، دول أول ${shown.length}` : ""}):`,
            ...shown.map((row, i) => `  ${i + 1}. ${row}`),
          ].join("\n")
        : "";
      return `- المرحلة ${o.stageNo} · ${o.agentKey} · ${o.status}: ${body}${records}`;
    });
    parts.push(
      "",
      "مخرجات المراحل السابقة في نفس التشغيل (نفس run_id فقط):",
      ...lines,
      "",
      "أي مرحلة مالهاش مخرج: اكتبها في missing_information كأصل غايب — متحكمش عليها كإنها متسقة.",
    );
  }

  if (input.evidence) parts.push(...evidenceBlock(input.evidence));

  return parts.join("\n");
}

/**
 * The self score is recorded, never trusted as the gate. A model that grades its own
 * work moves the number with the wording of the prompt, not with the quality of the
 * output, so the gate reads the separate judge (see judge.ts). This function stays for
 * the stored comparison and for older rows.
 */
export function qualityGate(output: AgentOutput & { self_score?: unknown }, thresholdPercent: number): boolean {
  if (output.self_score && typeof output.self_score === "object") {
    return passesQualityGate(output.self_score, thresholdPercent);
  }
  return output.quality_score * 10 >= thresholdPercent;
}

/**
 * The rows the contract refused, quoted back to the model verbatim.
 *
 * A rejection like «matrix_not_tagged: 4 سطر من 4» tells the model how many rows failed and nothing
 * about which ones or what they looked like. The retry then re-reads its own answer and guesses —
 * and guessed wrong twice in a real run. So the failed rows are copied into the retry prompt, in
 * order, with the exact shape each one must come back in.
 */
export function rowRepairNote(parsed: unknown, errors: string[]): string {
  const rowChecks = ["matrix_not_tagged", "distribution_not_tagged", "row_incomplete", "script_row_incomplete", "matrix_empty", "script_missing"];
  if (!errors.some((error) => rowChecks.some((code) => error.startsWith(code)))) return "";
  const record = parsed as { recommendations?: unknown } | null;
  const rows = Array.isArray(record?.recommendations) ? record.recommendations.map((row) => String(row)) : [];
  if (rows.length === 0) return "";
  const shape = "[قناة: …] [رحلة: …] نص الرسالة";
  return [
    "",
    "---",
    "الأسطر اللي رُفضت، بالحرف وبالترتيب زي ما رجّعتها:",
    ...rows.map((row, index) => `${index + 1}) ${row}`),
    "",
    "الشكل المطلوب لكل سطر بالحرف:",
    shape,
    "رجّع نفس الأسطر دي بالظبط، وحط قدام كل سطر [قناة: …] و[رحلة: …] من البراند برين. ممنوع تشيل سطر، وممنوع تغيّر ترتيبهم.",
  ].join("\n");
}

/**
 * One stage, end to end — and **not called by any route today**.
 *
 * Nothing in `app/` or `lib/` imports this; only the tests do, with a stub provider. It is the biggest
 * spender in the codebase, so a reader who finds it here must not assume the pipeline is running behind a
 * route and therefore behind the organization's allowance. Whoever wires it up reads the month first, with
 * `readAllowance` from `lib/org/quota`, exactly as `playground`, `landing/generate` and `benchmark/run` do.
 */
export async function executeStage(
  input: StageInput,
  deps: {
    provider: ModelProvider;
    judge: ModelProvider;
    limit: LimitState;
    judgeStages?: Set<string>;
    /** Where a paid call writes what it spent. Absent means the stage's calls are not recorded. */
    record?: (usage: { model: string | null; tokensIn: number | null; tokensOut: number | null }) => Promise<void>;
  },
): Promise<StageResult> {
  // The daily counter is our own guard, not the provider's ceiling — but a guard that only reports
  // is not a guard. It stopped the stage here, then it was made advisory and the stage spent a call
  // the counter had already refused, so an open loop ran until the provider's 429 named it. It stops
  // the stage again, before the model is asked, and the run records the reason with the numbers.
  // The permit the provider will ask for. The counter here is the one the caller already read, so the
  // stage is refused before the model is asked — and the provider refuses a call that carries no permit.
  const permit = issueSpendPermit({ requestsToday: deps.limit.used, record: deps.record });
  if (!permit.ok) {
    return { status: "failed", reason: permit.refusal.code, error: permit.refusal.message, tokensIn: 0, tokensOut: 0, calls: [] };
  }

  let text: string;
  let tokensIn = 0;
  let tokensOut = 0;
  let provider = deps.provider.key;
  const calls: StageCall[] = [];
  // The shape of the last call: finish reason, raw length, prompt length.
  let lastShape: { finish: string; raw: number; prompt: number } = { finish: "unknown", raw: 0, prompt: 0 };
  const startedAt = Date.now();
  try {
    // A stage that owes twenty seven-cell rows needs the room to write them. The default cap is
    // 2048 tokens, and an answer cut at the cap is not a shorter answer: it is broken JSON, which
    // is why a copy stage returned "unparseable" and an empty reasoning instead of twenty lines.
    const systemPrompt = buildSystemPrompt(input);
    const userPrompt = buildUserPrompt(input);
    const result = await deps.provider.generate({ system: systemPrompt, prompt: userPrompt, maxTokens: STAGE_MAX_TOKENS }, permit.permit);
    // Why the answer is unparseable is a measurement, not a guess: a cut answer and a prose answer
    // need different fixes, and the difference is in these three numbers.
    const shape = { finish: result.finishReason ?? "unknown", raw: result.text.length, prompt: systemPrompt.length + userPrompt.length };
    text = result.text;
    tokensIn = result.tokensIn;
    tokensOut = result.tokensOut;
    provider = result.provider;
    calls.push({ kind: "writer", round: 1, model: result.provider ?? null, promptTokens: tokenOrNull(result.tokensIn), completionTokens: tokenOrNull(result.tokensOut), durationMs: Date.now() - startedAt, outcome: "ok", errorText: null, ...rawOf(result.text) });
    lastShape = shape;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    calls.push({ kind: "writer", round: 1, model: deps.provider.key, promptTokens: null, completionTokens: null, durationMs: Date.now() - startedAt, outcome: "http_error", errorText: message.slice(0, 500), ...rawOf(null) });
    if (err instanceof NoModelKeyError) {
      return { status: "failed", reason: "no_model_key", error: err.message, tokensIn: 0, tokensOut: 0, calls };
    }
    // A spent allowance is not the model being wrong: it says when it comes back. وحصة المزوّد مش حصتنا:
    // كود مختلف ورسالة مختلفة، عشان التاجر مايدوّرش في ميزانية مالها علاقة.
    if (isProviderQuota(message)) {
      return { status: "failed", reason: "provider_quota", error: `${PROVIDER_QUOTA_MESSAGE} [${message}]`, tokensIn: 0, tokensOut: 0, calls };
    }
    if (isQuotaError(message)) {
      return { status: "failed", reason: "quota_exhausted", error: `${QUOTA_MESSAGE} [${message}]`, tokensIn: 0, tokensOut: 0, calls };
    }
    return { status: "failed", reason: "model_error", error: message, tokensIn: 0, tokensOut: 0, calls };
  }

  // رد اتقطع في نصه بيتقفل ويتحفظ بدل ما يضيع: `repairTruncatedJson` بتكمّل الأقواس الناقصة.
  // قارئ واحد للرد: بيسمّي الإصلاح اللي احتاجه («مفتاح من غير تنصيص» غير «كائن مش مغلق»)، لأن
  // «unparseable» وحدها بعتت ساعتين ورا رد مقطوع ماكانش موجود.
  const firstRead = parseModelJson(text);
  let parsed = firstRead.value;
  // Which skills this stage loaded is a fact the code owns: the same list goes into the prompt and
  // into the log. It is filled the moment the object exists — before any check reads it — because a
  // stage was refused for skills_not_declared on every attempt while the load was known exactly.
  parsed = withLoadedSkills(parsed, input);
  let errors: string[] = [];
  /** مين رفض الرد: الشكل، ولا الاختبار الذاتي، ولا قواعد المرحلة. */
  let rejectedBy = "none";
  if (parsed === null) {
    errors = ["unparseable"];
    if (calls.length) {
      const last = calls[calls.length - 1];
      if (last) {
        last.outcome = "parse_error";
        last.errorText = `unparseable: finish_reason=${lastShape.finish} raw_len=${lastShape.raw} prompt_len=${lastShape.prompt} head=${JSON.stringify(text.slice(0, 160))}`;
      }
    }
  }
  else {
    const validation = validateOutput(parsed);
    const test = selfTest(parsed);
    if (!validation.ok || !test.passed) {
      errors = [...validation.errors, ...test.failures];
      rejectedBy = validation.ok ? "selftest" : "validate";
    } else {
      errors = stageErrors(input.agentKey, parsed as AgentOutput, input.brandBrain, input.priorOutputs ?? []);
      rejectedBy = "stage_rules";
    }
    // **مين رفض الرد**، مش إن الرد اترفض. رسالة الفشل اللي بتوصف آخر محاولة إنقاذ خلّت ساعتين يضيعوا
    // على موديل رد رد كامل من أول مرة: النداء الأول كان `ok` وردّه 5,561 حرف وفيه كل الحقول، والرفض
    // كان من قاعدة مرحلة مش من الشكل — ومحدش شاف ده في السجل.
    if (errors.length && calls.length) {
      const last = calls[calls.length - 1];
      if (last) last.errorText = `rejected: by=${rejectedBy} errors=${errors.slice(0, 8).join(" | ")}`;
    }
  }


  // One corrective retry, quoting the exact validation errors back to the model. The
  // second answer is the one judged; a third attempt belongs to the orchestrator, not here.
  if (errors.length > 0) {
    // Prose instead of an object is the call failing to produce the shape, not the
    // content failing the check — so the retry asks for the shape in as many words.
    const shapeNote = errors.includes("unparseable")
      ? "Your previous answer was not a JSON object at all. Return ONE JSON object and nothing else: no prose, no explanation, no ``` fences."
      : `Your previous answer was rejected by the validator with these errors:\n- ${errors.join("\n- ")}`;
    // Two of these are about the words, not the shape, and the model needs them spelled out:
    // a JSON object inside a text field is the machine's shape leaking into the copy, and فصحى
    // where the brand speaks Egyptian is the wrong voice. Neither is fixed by re-reading a key.
    const wordingNote = errors.some((e) => e.startsWith("raw_json") || e.startsWith("msa_wording"))
      ? "\nقواعد النص: كل حقل نصي لازم يكون نص عادي جاهز للقراءة — ممنوع تحط كائن JSON جوه أي حقل. والكوبي بالعامية المصرية: ممنوع «اكتشفي/استمتعي/أناقتك/فورًا/يمكنك/خلي إطلالتك»، واستخدم «خدي/اطلبي/بتدوري/دلوقتي»."
      : "";
    // The repair carries the contract and the errors, not the whole stage prompt again: the first
    // call already had it, and a repair prompt that doubles the length is where the unparseable
    // answers were coming from. The stage's own rows come back with the errors instead.
    const corrective = [
      "المهمة نفسها اللي فوق، بس الرد اتّرفض. صلّح اللي مكتوب في الأخطاء وارجع نفس الكائن.",
      contractInstruction(input.agentKey),
      shapeNote + wordingNote + rowRepairNote(parsed, errors),
      "Return the corrected JSON object only.",
    ].filter(Boolean).join("\n\n");
    const repairStart = Date.now();
    try {
      const second = await deps.provider.generate({ system: corrective, prompt: buildUserPrompt(input), maxTokens: STAGE_MAX_TOKENS }, permit.permit);
      tokensIn += second.tokensIn;
      tokensOut += second.tokensOut;
      calls.push({ kind: "repair", round: 2, model: second.provider ?? null, promptTokens: tokenOrNull(second.tokensIn), completionTokens: tokenOrNull(second.tokensOut), durationMs: Date.now() - repairStart, outcome: "ok", errorText: null, ...rawOf(second.text) });
      text = second.text;
      // الرد المصلَّح اللي مش JSON **ماياخدش مكان** رد سليم: الكائن اللي قبل النداء التصحيحي هو أحسن
      // حاجة عندنا، ورميه كان بيخلّي محاولة الإنقاذ الأخيرة (كائن صغير) هي اللي بترسم رسالة الفشل —
      // فالمستخدم يقرا «حقل مطلوب ناقص (business_goal)» عن كائن مالهوش علاقة برد الموديل.
      const beforeRepair = parsed;
      const secondRead = parseModelJson(second.text);
      const repaired = withLoadedSkills(secondRead.value, input);
      parsed = repaired ?? beforeRepair;
      errors = [];
      if (repaired === null) {
        errors = ["unparseable"];
        if (calls.length) {
          const last = calls[calls.length - 1];
          if (last) {
            last.outcome = "parse_error";
            // The repair call is where the unparseable answers actually came from; measuring only
            // the writer pointed at the wrong call.
            // The opening characters come with the numbers: a reading beats a second guess.
            last.errorText = `unparseable(repair): finish_reason=${second.finishReason ?? "unknown"} raw_len=${second.text.length} prompt_len=${corrective.length + buildUserPrompt(input).length} kept_previous=${beforeRepair !== null} head=${JSON.stringify(second.text.slice(0, 160))}`;
          }
        }
      }
      else {
        const v2 = validateOutput(parsed);
        const t2 = selfTest(parsed);
        if (!v2.ok || !t2.passed) errors = [...v2.errors, ...t2.failures];
        else
          errors = stageErrors(input.agentKey, parsed as AgentOutput, input.brandBrain, input.priorOutputs ?? []);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      calls.push({ kind: "repair", round: 2, model: deps.provider.key, promptTokens: null, completionTokens: null, durationMs: Date.now() - repairStart, outcome: "http_error", errorText: message.slice(0, 500), ...rawOf(null) });
      errors = errors.length ? errors : ["retry_failed"];
    }
  }

  // الرد المصلَّح ممكن يكون ناقص حقول العقد: اللي اتقطع هو اللي كان فيه. بدل ما نرفض المخرج كله، بنطلب
  // الحقول الناقصة لوحدها ونلزّقها — إعادة الطلب كله من الأول هي اللي كانت بتقطع تاني.
  let missingKeys = errors.map((error) => /^missing_field:(.+)$/.exec(error)?.[1] ?? "").filter(Boolean);
  // محاولتين مش واحدة: الرد اللي اتقطع مرة بيتقطع تاني لو طلبنا منه نفس الحجم. المحاولة التانية بتطلب
  // الحقول اللي لسه ناقصة بس — والحقل اللي بيرجع فاضي بيفضل ناقص، فالمرحلة بتفشل بسبب مقروء.
  for (let fillRound = 0; fillRound < 2 && parsed !== null && missingKeys.length > 0; fillRound += 1) {
    const fillStart = Date.now();
    try {
      const fill = await deps.provider.generate(
        {
          system: [
            "المخرج السابق كان ناقص حقول. رجّع كائن JSON فيه الحقول الناقصة دي بس، من غير أي كلام تاني:",
            missingKeys.join(" · "),
            // العقد بيشترط وجود الحقول دي، واللي بيقيسه بيعدّي على النص الفاضي كأنه مش موجود. تعليمة
            // «سيبه فاضي» كانت بتخلي النداء يفشل مضمون على الحقول الإلزامية — والنداء كان بيتبعت من غير
            // مخرج المرحلة نفسه، فالموديل ماكانش قدامه حاجة يكتب منها.
            "الحقول النصية الإلزامية (summary, business_goal, reasoning) لازم ترجع نص مش فاضي مبني على المخرج السابق اللي تحت — مش شرح إنك كتبت، ومش null.",
            "حقول القوايم (facts, recommendations, assumptions, missing_information, brand_brain_updates, sources, frameworks_used) ترجع مصفوفة، والفاضية مسموحة.",
            "ممنوع أسوار ``` وممنوع شرح. أي رقم أو ادعاء جديد من عندك مرفوض — انقل من المخرج السابق.",
          ].join("\n"),
          // المخرج السابق نفسه هو المادة اللي بيتكتب منها الحقل الناقص.
          prompt: [buildUserPrompt(input), "", "المخرج السابق (ناقص):", JSON.stringify(parsed).slice(0, 6000)].join("\n"),
          maxTokens: 2000,
        },
        permit.permit,
      );
      tokensIn += fill.tokensIn;
      tokensOut += fill.tokensOut;
      calls.push({ kind: "repair", round: 4, model: fill.provider ?? null, promptTokens: tokenOrNull(fill.tokensIn), completionTokens: tokenOrNull(fill.tokensOut), durationMs: Date.now() - fillStart, outcome: "ok", errorText: null, ...rawOf(fill.text) });
      const extra = parseModelJson(fill.text).value as Record<string, unknown> | null;
      if (extra && typeof extra === "object") {
        parsed = { ...(parsed as Record<string, unknown>), ...extra };
        const v4 = validateOutput(parsed);
        const t4 = selfTest(parsed);
        errors = !v4.ok || !t4.passed ? [...v4.errors, ...t4.failures] : stageErrors(input.agentKey, parsed as AgentOutput, input.brandBrain, input.priorOutputs ?? []);
        // اللي لسه ناقص بعد الدمج هو اللي بيتطلب في المحاولة التانية — مش نفس القايمة الأولى.
        missingKeys = errors.map((error) => /^missing_field:(.+)$/.exec(error)?.[1] ?? "").filter(Boolean);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      calls.push({ kind: "repair", round: 4, model: deps.provider.key, promptTokens: null, completionTokens: null, durationMs: Date.now() - fillStart, outcome: "http_error", errorText: message.slice(0, 500), ...rawOf(null) });
    }
  }

  // A stage that owes twenty records delivers a handful: the model stops before the work does.
  // It is asked in small batches instead — five records a call, up to five calls — and each call is
  // shown the records already written so it cannot repeat them. The check runs on the merged list,
  // never on a batch, so five short batches cannot pass as one full artefact.
  const quota = input.agentKey ? ARTEFACT_QUOTA[input.agentKey] : undefined;
  if (parsed !== null && quota && !errors.includes("unparseable")) {
    const batch = 5;
    // The slots come from the matrix the run actually built, passed down as records.
    const matrixRows = (input.priorOutputs ?? []).find((prior) => prior.agentKey === "agent_12")?.recommendations ?? [];
    const objectionRows = (input.priorOutputs ?? []).find((prior) => prior.agentKey === "agent_18")?.recommendations ?? [];
    const slots = input.agentKey === "agent_15" ? slotsFromMatrix(matrixRows.map(String), objectionRows.map((row) => String(row).split("←")[0] ?? ""), quota.min) : [];
    let rows = ((parsed as AgentOutput).recommendations ?? []).map((row) => String(row ?? "").trim()).filter(Boolean);
    for (let round = 0; round < 5; round += 1) {
      const complete = rows.filter((row) => cellsOf(row) >= quota.cells);
      const missing = quota.min - complete.length;
      if (missing <= 0) break;
      // Each record is written for one slot of the plan. The variety is then the brand's own plan
      // instead of a request the model can answer by changing the hook and keeping the body.
      // Five slots, five rows: each row is written for one cell of the plan and says which, so a
      // repeated body cannot fill two different slots and the count and the variety move together.
      const batchSlots = slots.slice(complete.length, complete.length + Math.min(batch, missing));
      const slotLines = batchSlots.map(
        (slot, i) =>
          `  ${i + 1}. قناة ${slot.channel} · مرحلة الوعي ${slot.journey}${slot.objection ? ` · الاعتراض ${slot.objection}` : ""} — الوسم [خانة: ${slot.ref}]`,
      );
      const ask = [
        contractInstruction(input.agentKey),
        "",
        "---",
        slotLines.length
          ? [
              "اكتب سطر واحد لكل خانة من دول بالترتيب، ومفيش سطر زيادة:",
              ...slotLines,
              `كل سطر ${quota.cells} خانات مفصولة بـ«|» — مش جملة واحدة ومش فقرة — وبعدها وسم خانته زي ما هو مكتوب.`,
              // A literal row, because «seven cells» is a rule and a row is a picture: the batch
              // answered with a sentence per slot twice while the rule was in front of it.
              "مثال الشكل بالحرف: هوك قصير | جسم بفايدة ورقم | دليل من البراند برين | اطلبيها دلوقتي | إنستجرام | واعي بالمشكلة | إعلان قصير [خانة: إنستجرام / واعي بالمشكلة]",
            ].join("\n")
          : "",
        complete.length ? "السطور اللي كتبتها بالفعل — ممنوع تكرار أي واحد منهم أو أي جسم منهم:" : "",
        ...complete.map((row) => `- ${row}`),
        "",
        `اكتب ${Math.min(batch, missing)} ${quota.unit} جديد، كل سطر ${quota.cells} خانات مفصولة بـ«|»، كل واحد بزاوية وجسم مختلف عن اللي فوق.`,
        // The tags are what the next stage reads the rows by. A batch of twenty plain lines is twenty
        // lines nobody can route, and the stage was refused for exactly that.
        DISTRIBUTION_AGENTS.has(String(input.agentKey))
          ? "كل سطر لازم ينتهي بالوسمين: [قناة: <القناة>] [رحلة: <مرحلة الوعي>] — سطر من غيرهم مرفوض."
          : "",
        "ولا تنسى skills_used: مصفوفة ids من اللي فوق.",
        "رجّع نفس الكائن كامل، وrecommendations فيه القديم والجديد مع بعض.",
      ].filter((line) => line !== "").join("\n");
      const start = Date.now();
      try {
        const more = await deps.provider.generate({ system: ask, prompt: buildUserPrompt(input), maxTokens: STAGE_MAX_TOKENS }, permit.permit);
        tokensIn += more.tokensIn;
        tokensOut += more.tokensOut;
        const extra = extractJson(more.text) as AgentOutput | null;
        calls.push({ kind: "writer", round: round + 3, model: more.provider ?? null, promptTokens: tokenOrNull(more.tokensIn), completionTokens: tokenOrNull(more.tokensOut), durationMs: Date.now() - start, outcome: extra ? "ok" : "parse_error", errorText: extra ? null : "batch_unparseable", ...rawOf(more.text) });
        if (!extra) break;
        const before = complete.length;
        rows = [...new Set([...rows, ...(extra.recommendations ?? []).map((row) => String(row ?? "").trim()).filter(Boolean)])];
        // Only the records and the skill list come from a batch answer. Spreading the whole object
        // let an empty `reasoning` from the batch wipe the one the first answer wrote, and the stage
        // was then refused for empty_reasoning — a defect this merge created, not the model.
        parsed = {
          ...(parsed as AgentOutput),
          recommendations: rows,
          skills_used: (extra.skills_used ?? (parsed as AgentOutput).skills_used),
        };
        text = JSON.stringify(parsed);
        const grown = rows.filter((row) => cellsOf(row) >= quota.cells).length;
        if (grown <= before) break; // a batch that adds nothing is the model's answer: stop asking.
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        calls.push({ kind: "writer", round: round + 3, model: deps.provider.key, promptTokens: null, completionTokens: null, durationMs: Date.now() - start, outcome: "http_error", errorText: message.slice(0, 300), ...rawOf(null) });
        break;
      }
    }
    if (rows.length) {
      const v3 = validateOutput(parsed);
      const t3 = selfTest(parsed);
      errors = !v3.ok || !t3.passed ? [...v3.errors, ...t3.failures] : stageErrors(input.agentKey, parsed as AgentOutput, input.brandBrain, input.priorOutputs ?? []);
    }
  }

  // الحقول اللي جواها ليستة: الموديل بيكتب واحد ويسكت، والبوابة بترفض العدد. نفس اللي حصل في
  // `recommendations` واتحل بدفعات — بس هنا الحقل جوه `brand_brain_updates` مش صف في قايمة.
  //
  // الكوتة **معلنة** في مكان واحد لكل وكيل، والمحرك بيقراها: حد أدنى + شكل السطر. أي حقل ليستة جديد
  // بيتظبط بسطر هنا، مش بكود جديد لكل حقل — وكل مرة كان بيحصل واحد ورا التاني (`cta_library`، `faq`).
  if (parsed !== null && input.agentKey) {
    const quotas = LIST_QUOTAS[input.agentKey] ?? [];
    // رقم الجولة لازم يعدّ تصاعدي على مستوى المرحلة، مش على مستوى الحلقة: حقلين بيتعبّوا في نفس
    // المرحلة كانوا بيسجلوا `round=5` الاتنين، فالعدد في `stage_calls` مابيتعدّش. كل حقل واخد
    // نافذتين (دورتين)، فالترقيم بيمشي ٥،٦ للحقل الأول و٧،٨ للتاني — والترتيب هو ترتيب النداء.
    for (const [quotaIndex, quota] of quotas.entries()) {
      const current = listValueOf(parsed, quota.field);
      let lines = current;
      // دورتين بس: طلب العناصر الناقصة بعددها، وبعدها وقوف بسبب مكتوب بدل ما نحرق توكِنز في محاولة فاشلة.
      for (let round = 0; round < 2 && lines.length < quota.min; round += 1) {
        const need = quota.min - lines.length;
        const ask = [
          `اكتب ${need} ${quota.unit} ${quota.unit === "سؤال" ? "جديد" : "جديدة"} بس — مفيش أي كلام تاني، ومفيش شرح.`,
          `كل ${quota.unit} في سطر لوحده بالشكل: ${quota.shape}`,
          lines.length ? "اللي كتبته بالفعل — ممنوع تكراره:" : "",
          ...lines.map((line) => `- ${line}`),
          "رجّع السطور الجديدة بس.",
        ].filter(Boolean).join("\n");
        const started = Date.now();
        try {
          const more = await deps.provider.generate({ system: ask, prompt: buildUserPrompt(input), maxTokens: 1200 }, permit.permit);
          tokensIn += more.tokensIn;
          tokensOut += more.tokensOut;
          const fresh = linesFromText(more.text).filter((line) => !lines.includes(line));
          calls.push({ kind: "writer", round: 5 + quotaIndex * 2 + round, model: more.provider ?? null, promptTokens: tokenOrNull(more.tokensIn), completionTokens: tokenOrNull(more.tokensOut), durationMs: Date.now() - started, outcome: fresh.length ? "ok" : "parse_error", errorText: fresh.length ? null : `list_top_up_empty:${quota.field}`, ...rawOf(more.text) });
          if (!fresh.length) break;
          lines = [...lines, ...fresh];
          parsed = withListValue(parsed, quota.field, lines);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          calls.push({ kind: "writer", round: 5 + quotaIndex * 2 + round, model: deps.provider.key, promptTokens: null, completionTokens: null, durationMs: Date.now() - started, outcome: "http_error", errorText: message.slice(0, 300), ...rawOf(null) });
          break;
        }
      }
      if (lines.length < quota.min && typeof console !== "undefined") {
        console.error("[quota] list still short", { agentKey: input.agentKey, field: quota.field, have: lines.length, need: quota.min });
      }
    }
    if (quotas.length) {
      const v = validateOutput(parsed);
      const t = selfTest(parsed);
      if (!v.ok || !t.passed) errors = [...v.errors, ...t.failures];
      else errors = stageErrors(input.agentKey, parsed as AgentOutput, input.brandBrain, input.priorOutputs ?? []);
    }
  }

  // الحقول المفردة اللي البوابة بتطلبها: نداء واحد للحقل الناقص، بحدوده وبشكله. مش «صلّح»، ومش جولة
  // تانية — الحقل بيتطلب لوحده، ولو رجع كلام مش حقل بنقف بسبب مكتوب.
  if (parsed !== null && input.agentKey) {
    const scalars = SCALAR_TOP_UPS[input.agentKey] ?? [];
    const quotaRounds = (LIST_QUOTAS[input.agentKey]?.length ?? 0) * 2;
    let changed = false;
    for (const [scalarIndex, scalar] of scalars.entries()) {
      if (scalarValueOf(parsed, scalar.field)) continue;
      const started = Date.now();
      try {
        const one = await deps.provider.generate({ system: scalar.ask, prompt: buildUserPrompt(input), maxTokens: 300 }, permit.permit);
        tokensIn += one.tokensIn;
        tokensOut += one.tokensOut;
        const line = linesFromText(one.text)[0] ?? "";
        const words = line.split(/\s+/).filter(Boolean);
        const usable = line.length > 1 && (!scalar.maxWords || words.length <= scalar.maxWords);
        calls.push({ kind: "repair", round: 5 + quotaRounds + scalarIndex, model: one.provider ?? null, promptTokens: tokenOrNull(one.tokensIn), completionTokens: tokenOrNull(one.tokensOut), durationMs: Date.now() - started, outcome: usable ? "ok" : "parse_error", errorText: usable ? null : `single_field_unusable:${scalar.field}`, ...rawOf(one.text) });
        if (usable) {
          parsed = withScalarValue(parsed, scalar.field, line);
          changed = true;
        } else if (typeof console !== "undefined") {
          console.error("[single] answer is not a field", { agentKey: input.agentKey, field: scalar.field, chars: line.length, words: words.length });
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        calls.push({ kind: "repair", round: 5 + quotaRounds + scalarIndex, model: deps.provider.key, promptTokens: null, completionTokens: null, durationMs: Date.now() - started, outcome: "http_error", errorText: message.slice(0, 300), ...rawOf(null) });
      }
    }
    if (changed) {
      const v = validateOutput(parsed);
      const t = selfTest(parsed);
      if (!v.ok || !t.passed) errors = [...v.errors, ...t.failures];
      else errors = stageErrors(input.agentKey, parsed as AgentOutput, input.brandBrain, input.priorOutputs ?? []);
    }
  }

  // محاولة أخيرة بالحد الأدنى: موديل رجّع نثر مرتين مش هيرجع الكائن الكامل تالت مرة، بس ممكن يرجّع كائن
  // صغير. الطلب بيقلّص العقد لأصغر حاجة مفيدة بدل ما يعيد نفس اللي فشل.
  if (parsed === null) {
    const minimal = [
      "المخرج السابق مش JSON. رجّع كائن JSON واحد صغير وبس، من غير أي كلام قبله أو بعده:",
      '{"summary": "<ملخص المخرج>", "facts": [{"text": "<ادعاء>", "tag": "FACT|INFERENCE|ASSUMPTION|MISSING", "source": "<من فين>", "confidence": 0}]}',
      "ممنوع أسوار وممنوع شرح. لو المعلومة مش موجودة اكتبها في summary وحط facts فاضية.",
    ].join("\n");
    const lastStart = Date.now();
    try {
      const third = await deps.provider.generate({ system: minimal, prompt: buildUserPrompt(input), maxTokens: Math.min(STAGE_MAX_TOKENS, 2000) }, permit.permit);
      tokensIn += third.tokensIn;
      tokensOut += third.tokensOut;
      calls.push({ kind: "repair", round: 3, model: third.provider ?? null, promptTokens: tokenOrNull(third.tokensIn), completionTokens: tokenOrNull(third.tokensOut), durationMs: Date.now() - lastStart, outcome: "ok", errorText: null, ...rawOf(third.text) });
      text = third.text;
      parsed = withLoadedSkills(parseModelJson(third.text).value, input);
      // الأخطاء بتتحسب من جديد على الرد التالت. من غير كده الرد المصلَّح كان بيعدّي وفيه «unparseable»
      // قديم من المحاولة اللي قبله، فالمرحلة تترفض بردّ اتصلح فعلًا.
      if (parsed !== null) {
        const v3 = validateOutput(parsed);
        const t3 = selfTest(parsed);
        errors = !v3.ok || !t3.passed ? [...v3.errors, ...t3.failures] : stageErrors(input.agentKey, parsed as AgentOutput, input.brandBrain, input.priorOutputs ?? []);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      calls.push({ kind: "repair", round: 3, model: deps.provider.key, promptTokens: null, completionTokens: null, durationMs: Date.now() - lastStart, outcome: "http_error", errorText: message.slice(0, 500), ...rawOf(null) });
    }
  }

  if (parsed === null) {
    // «المخرج مش JSON» مش تشخيص: بعد تلات محاولات، اللي بيفيد إننا نشوف الموديل رجّع إيه. أول ٢٠٠ حرف
    // من الرد بيمشي مع الرسالة، و`stage-labels` بتعرضها للمستخدم بدل الجملة العامة.
    const head = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    return { status: "failed", reason: "unparseable", error: `unparseable: بعد ٣ محاولات، أول ٢٠٠ حرف من رد الموديل: «${head}» · الطول ${String(text ?? "").length} · آخر سبب: ${calls.length ? String(calls[calls.length - 1]?.errorText ?? "").slice(0, 120) : "مفيش"}`, tokensIn, tokensOut, calls };
  }
  if (errors.length > 0) {
    return { status: "needs_retry", reason: "invalid_output", errors, raw: text, tokensIn, tokensOut, calls };
  }

  // Stored text is what a person reads: a JSON blob left inside a field is rendered into
  // lines here even when the retry could not talk the model out of it.
  const output = normalizeOutputText(parsed as AgentOutput);

  // What the stage asked to call, decided outside the model's reach. A refused call is recorded and
  // the stage keeps going: the run must not fall because an agent reached for something it was not
  // granted. With TOOL_LAYER off this is an empty list and nothing is recorded.
  const toolDecisions = decideToolCalls(output, input.toolGrants ?? []);

  // The writer is done; now somebody else reads it. A judge that cannot answer is a
  // retryable failure, not a rejected stage: nothing was judged.
  // A stage outside JUDGED_STAGES is written once and checked by the contract. It is
  // stored as done with judged:false — never presented as independently judged.
  const judgedStages = deps.judgeStages ?? JUDGED_STAGES;
  if (!judgedStages.has(String(input.agentKey))) {
    // النسبة من الدرجة الحقيقية، و`null` لما مفيش تقييم — صفر بيقول «وحش» وهو مش عارف.
    const selfPercent = selfScorePercent(output);
    const floor = selfScoreFloor(output);
    if (floor) {
      return {
        status: "needs_retry",
        reason: "self_score_floor",
        errors: [floor],
        raw: text,
        percent: selfPercent,
        output,
        calls,
        tokensIn,
        tokensOut,
      };
    }
    return {
      status: "done",
      output,
      judge: {
        rubric: "self",
        dimensions: {},
        // مرحلة ما قيّمتش: المتوسط والنسبة `null` («مش متقيّم») مش صفر.
        average: selfPercent === null ? null : selfPercent / 10,
        percent: selfPercent,
        notes: ["مش محكّم مستقل — المرحلة دي بتتفحص بالعقد مش بنداء حكم تاني"],
        judged: false,
        tokensIn: 0,
        tokensOut: 0,
      },
      tokensIn,
      tokensOut,
      provider,
      calls,
      toolDecisions,
    };
  }

  const judgeStart = Date.now();
  const judged = await judgeOutput({ output, brandBrain: input.brandBrain, agentKey: input.agentKey }, { provider: deps.judge, permit: permit.permit });
  tokensIn += judged.tokensIn;
  tokensOut += judged.tokensOut;
  calls.push({
    kind: "judge",
    round: 1,
    model: deps.judge.key ?? null,
    promptTokens: tokenOrNull(judged.tokensIn),
    completionTokens: tokenOrNull(judged.tokensOut),
    durationMs: Date.now() - judgeStart,
    outcome: judged.ok ? "ok" : "http_error",
    errorText: judged.ok ? null : String(judged.error).slice(0, 500),
    ...rawOf(judged.raw),
  });
  if (!judged.ok) {
    return { status: "failed", reason: "judge_error", error: `judge_error: ${judged.error}`, tokensIn, tokensOut, calls };
  }

  // نسبة مش معروفة مش «أقل من الحد»: البوابة بتحكم على تقييم موجود.
  if (judged.verdict.percent !== null && judged.verdict.percent < input.qualityThreshold) {
    const weak = weakestDimensions(judged.verdict).map((w) => `${w.ar} ${w.score}/10`).join(" · ");
    return {
      status: "needs_retry",
      reason: "quality_gate",
      errors: [`quality_gate: ${judged.verdict.percent} < ${input.qualityThreshold} · أضعف: ${weak}`],
      raw: text,
      percent: judged.verdict.percent,
      judge: judged.verdict,
      calls,
      // The text stays with the result: the stage is flagged, not thrown away, and the run
      // continues on what was actually written.
      output,
      tokensIn,
      tokensOut,
    };
  }

  // The judge passed it, but the writer does not believe in its own answer. That is not a
  // failure — it is a stage a person should read before the chain builds on it.
  const floor = selfScoreFloor(output);
  if (floor) {
    return {
      status: "needs_retry",
      reason: "self_score_floor",
      errors: [floor],
      raw: text,
      percent: judged.verdict.percent,
      judge: judged.verdict,
      output,
      calls,
      tokensIn,
      tokensOut,
    };
  }

  return { status: "done", output, judge: judged.verdict, tokensIn, tokensOut, provider, calls, toolDecisions };
}
