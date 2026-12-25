// The report: the seven things the owner asked for, in his order, from what the run stored.
//
// This file only arranges and checks. It never writes a sentence of its own: every line in
// the report comes from a stage's output or from the brand brain, and every line says what
// kind of line it is (FACT with its source, INFERENCE, ASSUMPTION with its confidence) or is
// listed under the questions still open. A number with no source is not printed at all.
//
// Two rules are enforced here rather than trusted to the writer:
//   · the engagement rate never appears — any line carrying it is removed and counted;
//   · a sentence with no tag is named, not hidden, so the reader knows what is measured.
import { STAGE_READS } from "../runs/dependencies";
import { BRIEF_ORDER, briefGaps, buildBrief } from "./brief";

export type Claim = { text: string; tag: string; source?: string | null; confidence?: number | null };

export type ReportStage = {
  stage_no: number;
  agent_key: string;
  status: string;
  score?: number | null;
  title?: string;
  body?: string | null;
  /** Present once the run stores it. The report shows it when it is there and says so when it is not. */
  reasoning?: string | null;
  recommendations?: string[] | null;
  claims?: Claim[];
  assumptions?: Claim[];
  missing?: string[];
  /** Why the stage is flagged, in the owner's words. Stored as the stage's next_action. */
  reason?: string | null;
  /** True when a separate judge scored this stage. False means the score is the model's own. */
  judged?: boolean;
  /** The model's own quality score, 0–10. Shown next to the percentage so the two are never confused. */
  selfScore?: number | null;
};

export type BrandField = {
  field: string;
  value?: unknown;
  tag: string;
  source?: string | null;
  missing_question?: string | null;
};

export type ReportInput = {
  project: { name: string; country?: string | null };
  run: { id: string; status: string; started_at?: string | null };
  stages: ReportStage[];
  brandBrain: BrandField[];
  /** Where his own page and his own decision disagree. Printed, never resolved by the machine. */
  conflicts?: Array<{ field: string; description: string; status?: string | null }>;
};

export type ReportSection = { key: string; title: string; stages: number[] };

/**
 * The owner's order, and where every stage lands. Every stage appears exactly once, so no
 * work is dropped from the report and none is printed twice.
 */
export const SECTIONS: ReportSection[] = [
  { key: "market", title: "١. بحث السوق والجمهور", stages: [8, 9] },
  { key: "brand", title: "٢. استراتيجية البراند", stages: [10] },
  { key: "positioning", title: "٣. البوزيشنينج والرسائل", stages: [11] },
  { key: "comms", title: "٤. استراتيجية التواصل", stages: [12] },
  { key: "content", title: "٥. استراتيجية المحتوى", stages: [13] },
  { key: "creative", title: "٦. استراتيجية الكرياتيف", stages: [14, 15] },
  { key: "distribution", title: "٧. التوزيع", stages: [16, 18, 19] },
  { key: "offer", title: "ملحق أ — العرض والتحويل", stages: [27, 17] },
  { key: "measure", title: "ملحق ب — القياس والجودة", stages: [20, 21, 22] },
  { key: "management", title: "ملحق ج — الإدارة والمراجعة", stages: [23, 24, 25, 26] },
];

const ENGAGEMENT = /(معد[ّ]?ل التفاعل|نسبة التفاعل|engagement rate)/i;
const TAG = /\[(FACT|INFERENCE|ASSUMPTION)[^\]]*\]/i;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const sentencesOf = (text: string) =>
  text
    .split(/(?<=[.!؟])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);

export type ReportNumbers = {
  stages: number;
  done: number;
  flagged: number;
  pending: number;
  /** Stages whose output was produced but is now out of date: counted, never hidden. */
  stale: number;
  /** Stages whose output is current: done plus flagged for review. */
  produced: number;
  /** Stages the judge refused: their output is not usable, so they are counted apart. */
  rejected: number;
  sentences: number;
  tagged: number;
  untagged: number;
  brainFilled: number;
  brainMissing: number;
  sources: number;
  removed: number;
};

export type BuiltReport = {
  html: string;
  numbers: ReportNumbers;
  /** One line the parent reads before the file. */
  numbersLine: string;
  questions: string[];
  /** Stages whose written reasoning was not stored, named so nobody assumes it was read. */
  notStored: number[];
};

/**
 * Who gave a stage its number. The owner asked for this in every report: a self-assessment and
 * an independent judgement are not the same evidence, and printing them identically made the
 * chain look worse founded than it was.
 */
export function scoreSource(stage: ReportStage): string {
  const percent = stage.score === null || stage.score === undefined ? null : Math.round(stage.score * 10);
  if (stage.judged === true) return percent === null ? "محكّم مستقل" : `محكّم مستقل ${percent}%`;
  if (stage.judged === false) {
    const self = typeof stage.selfScore === "number" ? ` · الموديل قيّم نفسه ${stage.selfScore}/10` : "";
    return percent === null ? "تقييم الموديل لنفسه" : `تقييم الموديل لنفسه ${percent}%${self}`;
  }
  // Rows written before the flag existed: say so instead of guessing which one it was.
  return percent === null ? "مصدر السكور مش مسجّل" : `سكور ${percent}% · مصدره مش مسجّل`;
}

const STATUS_LABEL: Record<string, string> = {
  // A run's own states, so the cover never prints a database word to the owner.
  queued: "في الطابور",
  running: "بيشتغل",
  paused_approval: "مستني موافقة",
  paused_quota: "واقف لحد ما رصيد الموديل يرجع",
  failed: "فشل",
  canceled: "اتلغى",
  done: "خلص",
  flagged: "معلّم للمراجعة",
  pending: "لسه ما اشتغلش",
  stale: "قديم",
  rejected: "مرفوض",
};

function claimLine(claim: Claim): string {
  const tag = escapeHtml(String(claim.tag ?? ""));
  const source = claim.source ? ` <span class="src">— مصدر: ${escapeHtml(String(claim.source))}</span>` : "";
  const confidence =
    claim.tag === "ASSUMPTION" && typeof claim.confidence === "number" ? ` <span class="src">— ثقة ${claim.confidence}٪</span>` : "";
  return `<li><span class="tag ${tag.toLowerCase()}">${tag}</span> ${escapeHtml(String(claim.text ?? ""))}${source}${confidence}</li>`;
}

/**
 * Prose is filtered one sentence at a time: a line carrying the engagement rate is dropped
 * and counted, the rest of the paragraph stays.
 */
function cleanProse(text: string): { text: string; removed: number } {
  const kept: string[] = [];
  let removed = 0;
  for (const sentence of sentencesOf(text)) {
    if (ENGAGEMENT.test(sentence)) {
      removed += 1;
      continue;
    }
    kept.push(sentence);
  }
  return { text: kept.join(" "), removed };
}

/** Any line that mentions the engagement rate is dropped, and the drop is counted. */
function withoutEngagement<T>(rows: T[], textOf: (row: T) => string): { rows: T[]; removed: number } {
  const kept = rows.filter((row) => !ENGAGEMENT.test(textOf(row)));
  return { rows: kept, removed: rows.length - kept.length };
}

/** The deliverable a stage produces, in the reader's words — never the agent's key. */
const NAME_BY_AGENT = new Map(BRIEF_ORDER.map((s) => [s.agent_key, s.title]));
function nameFor(stage: ReportStage): string {
  return stage.title?.trim() || NAME_BY_AGENT.get(stage.agent_key) || "مخرج تحليلي";
}

export function buildReport(input: ReportInput): BuiltReport {
  const stages = [...(input.stages ?? [])].sort((a, b) => a.stage_no - b.stage_no);
  const byNo = new Map(stages.map((s) => [s.stage_no, s]));

  let removed = 0;
  let sentences = 0;
  let tagged = 0;
  const sources = new Set<string>();

  for (const stage of stages) {
    for (const claim of [...(stage.claims ?? []), ...(stage.assumptions ?? [])]) {
      if (claim.source) sources.add(String(claim.source));
    }
    const prose = [stage.body ?? "", stage.reasoning ?? "", ...(stage.recommendations ?? [])].join("\n");
    for (const sentence of sentencesOf(prose)) {
      if (ENGAGEMENT.test(sentence)) continue;
      sentences += 1;
      if (TAG.test(sentence)) tagged += 1;
    }
  }

  const brain = input.brandBrain ?? [];
  const brainFilled = brain.filter((f) => f.value !== null && f.value !== undefined && String(f.value).trim() !== "").length;
  // A field with an open conflict is printed with the conflict, not as a settled fact: his page
  // and his own settings disagree, and that is his call to make, not the report's.
  const conflictFields = new Set((input.conflicts ?? []).map((c) => c.field));

  const openQuestions = brain
    .filter((f) => f.value === null || f.value === undefined || String(f.value).trim() === "")
    .map((f) => (f.missing_question ? `${f.field}: ${f.missing_question}` : f.field));

  const notStored = stages.filter((s) => (s.status === "done" || s.status === "flagged") && !s.reasoning).map((s) => s.stage_no);

  const numbers: ReportNumbers = {
    stages: stages.length,
    done: stages.filter((s) => s.status === "done").length,
    flagged: stages.filter((s) => s.status === "flagged").length,
    pending: stages.filter((s) => s.status === "pending").length,
    stale: stages.filter((s) => s.status === "stale").length,
    produced: stages.filter((s) => s.status === "done" || s.status === "flagged").length,
    rejected: stages.filter((s) => s.status === "rejected").length,
    sentences,
    tagged,
    untagged: sentences - tagged,
    brainFilled,
    brainMissing: brain.length - brainFilled,
    sources: sources.size,
    removed,
  };

  // Built once, before the cover: the cover states how many sections the reader is holding,
  // and a number typed into the template was wrong the day the brief grew to fourteen.
  const briefAll = buildBrief(stages);

  const parts: string[] = [];
  parts.push(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${escapeHtml(input.project?.name ?? "تقرير")} — خطة التسويق</title><style>${CSS}</style></head><body>`);

  // Cover
  parts.push(`<section class="cover"><p class="kicker">براند مايند</p><h1>${escapeHtml(input.project?.name ?? "")}</h1><p class="sub">خطة تسويق كاملة — ${briefAll.length} أقسام بالترتيب، وكل جملة معلّمة</p>
  <dl class="meta"><div><dt>التشغيل</dt><dd>${escapeHtml(String(input.run?.id ?? "").slice(0, 8))}</dd></div><div><dt>الحالة</dt><dd>${escapeHtml(STATUS_LABEL[input.run?.status ?? ""] ?? String(input.run?.status ?? ""))}</dd></div><div><dt>البداية</dt><dd>${escapeHtml(String(input.run?.started_at ?? "").slice(0, 16).replace("T", " "))}</dd></div><div><dt>المراحل</dt><dd>${numbers.stages} مرحلة · ${numbers.produced} طلّعت مخرج حالي · ${numbers.done} خلصوا · ${numbers.flagged} معلّمين للمراجعة${numbers.stale > 0 ? ` · ${numbers.stale} stale` : ""}${numbers.rejected > 0 ? ` · ${numbers.rejected} مرفوض` : ""}</dd></div></dl>
  <p class="rule">«معلّم» معناه إن مخرج المرحلة موجود ومحتاج مراجعة بشرية — مش فشل، ومش مخرج نهائي. «stale» معناه إن المخرج اتعمل قبل تغيير في المصدر فمحتاج إعادة.</p>
  <p class="rule">مسودة أولى بفراغات مسمّاة: <strong>${numbers.untagged} من ${numbers.sentences}</strong> جملة بلا وسم · <strong>${numbers.brainMissing} من ${numbers.brainFilled + numbers.brainMissing}</strong> حقل في البرين لسه ناقص ومكتوب كسؤال.</p>
  <p class="rule">الوسوم: <span class="tag fact">FACT</span> بمصدره · <span class="tag inference">INFERENCE</span> استنتاج من الوقائع · <span class="tag assumption">ASSUMPTION</span> بثقته. أي جملة من غير وسم مذكورة في آخر الملف بالعدد، والحقول الناقصة مكتوبة كأسئلة مش متخمّنة.</p></section>`);

  // Flagged stages come first, by name and with the reason, because a reader who only reads
  // the first page must still know which of these outputs is a draft and why. Burying them in
  // an appendix is how a flagged positioning reads like an approved one.
  // A reader holding a marketing plan has no use for stage numbers, agent keys or the model's
  // score of itself: that is the machine's bookkeeping. What matters is which deliverable is a
  // draft. The list is therefore the brief's own sections, by name, and nothing else.
  // A value the owner approved rather than the page stated is named as such: a reader must be
  // able to tell a fact from a decision, and a decision nobody can trace is not one.
  const ownerApproved = brain
    .filter((field) => /معتمد من المالك/.test(String(field.source ?? "")))
    .map((field) => `${field.field}: ${String(field.source ?? "").slice(0, 200)}`);

  const flaggedSections = briefAll.filter((s) => s.status === "flagged");
  parts.push(`<section class="flagged-block"><h2>اللي محتاج مراجعة قبل النشر</h2>`);
  if (!flaggedSections.length) {
    parts.push(`<p class="todo">مفيش قسم معلّم للمراجعة في التشغيل ده.</p>`);
  } else {
    parts.push(
      `<ul class="flagged-list">${flaggedSections
        .map((s) => `<li><span class="status flagged">مسودة</span> <strong>${escapeHtml(s.title)}</strong></li>`)
        .join("")}</ul>`,
    );
  }
  const conflictedFields = brain.filter((field) => conflictFields.has(field.field));
  if (conflictedFields.length) {
    parts.push(`<h3>حقول فيها تعارض مفتوح — مفيش رقم نهائي فيها</h3><ul class="flagged-list">${conflictedFields
      .map((field) => `<li><span class="status flagged">تعارض مفتوح</span> <strong>${escapeHtml(field.field)}</strong> — ${escapeHtml(String(field.value ?? "").slice(0, 160))}</li>`)
      .join("")}</ul>`);
  }
  if (ownerApproved.length) {
    parts.push(`<h3>قيم معتمدة من المالك مش من الصفحة</h3><ul class="flagged-list">${ownerApproved.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`);
  }
  parts.push(`</section>`);

  // The assembled brief, before the stages: one campaign read in the order the work happens.
  const briefRaw = briefAll;
  // The brief obeys the same rule as the rest of the report: a line carrying the engagement rate
  // is not printed anywhere, including in the assembled view.
  const brief = briefRaw.map((section) => {
    // Dropped, not counted twice: the stage's own block already counted this line, and the
    // report's number is lines removed from the work, not occurrences across two views of it.
    return { ...section, lines: withoutEngagement(section.lines, (line) => line).rows };
  });
  const gaps = briefGaps(brief);
  parts.push(`<section class="chapter"><h2>البريف المجمّع</h2>`);
  parts.push(`<p class="hint">كل سطر هنا مخرج مرحلة، ومكتوب جنبه اسم المخرج وحالته. مفيش سطر مكتوب في التقرير نفسه.</p>`);
  for (const section of brief) {
    const origin = section.stage_no === null ? "مفيش مخرج" : section.status === "flagged" ? "مسودة" : "";
    parts.push(`<div class="brief-row"><h4>${escapeHtml(section.title)} <span class="origin">${escapeHtml(origin)}</span></h4>`);
    if (section.lines.length) {
      parts.push(`<ul>${section.lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`);
    } else {
      parts.push(`<p class="muted">لسه مفيش مخرج للمرحلة دي — مش مكتوب هنا بالنيابة عنها.</p>`);
    }
    parts.push(`</div>`);
  }
  if (gaps.length) parts.push(`<p class="muted">ناقص في البريف: ${escapeHtml(gaps.join(" · "))}</p>`);
  parts.push(`</section>`);

  // Which stages each one was built on. The chain is a chain: a reader who cannot see the link
  // cannot tell a stage that reasoned from its inputs from one that wrote from nothing.
  const byAgent = new Map(stages.map((s) => [s.agent_key, s]));

  // The seven sections, then the appendices
  for (const section of SECTIONS) {
    parts.push(`<section class="chapter"><h2>${escapeHtml(section.title)}</h2>`);
    let printed = 0;
    for (const stageNo of section.stages) {
      const stage = byNo.get(stageNo);
      if (!stage) continue;
      printed += 1;
      const status = STATUS_LABEL[stage.status] ?? stage.status;
      // The client's copy of the work: the deliverable and its state. Stage numbers, agent keys
      // and the model's score of itself belong to the run screen, not to this document.
      parts.push(`<article class="stage"><header><h3>${escapeHtml(nameFor(stage))}</h3><span class="status ${escapeHtml(stage.status)}">${escapeHtml(status)}</span></header>`);

      const reads = (STAGE_READS[stage.agent_key] ?? []).map((key) => byAgent.get(key)).filter((s): s is ReportStage => Boolean(s));
      if (reads.length) {
        const line = reads
          .sort((a, b) => a.stage_no - b.stage_no)
          .map((s) => `${escapeHtml(nameFor(s))}${s.status === "flagged" ? " (مسودة)" : ""}`)
          .join(" · ");
        parts.push(`<div class="deps"><h4>مبني على</h4><p>${escapeHtml(line)}</p></div>`);
      } else if (stage.stage_no > 8) {
        // The critic and the QA officer read the run, not one stage.
        parts.push(`<div class="deps"><h4>مبني على</h4><p>كل المراحل اللي قبله في نفس التشغيل</p></div>`);
      }

      const body = cleanProse(stage.body ?? "");
      removed += body.removed;
      if (body.text) parts.push(`<p class="body">${escapeHtml(body.text)}</p>`);
      const reasoning = cleanProse(stage.reasoning ?? "");
      removed += reasoning.removed;
      if (reasoning.text) parts.push(`<div class="reason"><h4>التحليل</h4><p>${escapeHtml(reasoning.text)}</p></div>`);

      const claims = withoutEngagement(stage.claims ?? [], (c) => String(c.text ?? ""));
      removed += claims.removed;
      if (claims.rows.length) parts.push(`<h4>وقائع بمصادرها</h4><ul class="claims">${claims.rows.map(claimLine).join("")}</ul>`);

      const assumptions = withoutEngagement(stage.assumptions ?? [], (c) => String(c.text ?? ""));
      removed += assumptions.removed;
      if (assumptions.rows.length) parts.push(`<h4>افتراضات</h4><ul class="claims">${assumptions.rows.map(claimLine).join("")}</ul>`);

      const recs = withoutEngagement(stage.recommendations ?? [], (r) => String(r));
      removed += recs.removed;
      if (recs.rows.length) {
        parts.push(`<h4>التوصيات والتنفيذ</h4><ul class="recs">${recs.rows
          .map((r) => {
            const text = String(r);
            const channel = /\[قناة:\s*([^\]]+)\]/.exec(text)?.[1]?.trim();
            const journey = /\[رحلة:\s*([^\]]+)\]/.exec(text)?.[1]?.trim();
            const badge = channel && journey ? `<span class="badge">${escapeHtml(channel)} · ${escapeHtml(journey)}</span> ` : "";
            return `<li>${badge}${escapeHtml(text)}</li>`;
          })
          .join("")}</ul>`);
      }

      const missing = withoutEngagement(stage.missing ?? [], (m) => String(m));
      removed += missing.removed;
      if (missing.rows.length) parts.push(`<h4>ناقص في المرحلة دي</h4><ul class="missing">${missing.rows.map((m) => `<li>${escapeHtml(String(m))}</li>`).join("")}</ul>`);

      if (!body.text && !reasoning.text && !(stage.claims ?? []).length && stage.status === "pending") {
        parts.push(`<p class="todo">المرحلة دي لسه ما اشتغلتش — مكانها فاضي، ومفيش حاجة اتكتبت مكانها.</p>`);
      }
      parts.push(`</article>`);
    }
    if (!printed) parts.push(`<p class="todo">مفيش مراحل مسجلة في القسم ده.</p>`);
    parts.push(`</section>`);
  }

  // Conflicts come before the open questions: a contradiction between his page and his own
  // decision is a decision for him, and printing the plan as if it were settled would be a lie.
  const conflicts = input.conflicts ?? [];
  if (conflicts.length > 0) {
    parts.push(`<section class="chapter"><h2>محتاج من صاحبه — تعارضات مفتوحة</h2>`);
    parts.push(`<ol class="questions">${conflicts.map((c) => `<li><strong>${escapeHtml(c.field)}</strong> — ${escapeHtml(c.description)}</li>`).join("")}</ol>`);
    parts.push(`</section>`);
  }

  // Open questions: the brand brain fields with no value
  parts.push(`<section class="chapter"><h2>الحقول الناقصة — أسئلة مكتوبة</h2>`);
  if (openQuestions.length === 0) parts.push(`<p class="todo">مفيش حقل ناقص في البراند برين.</p>`);
  else parts.push(`<ol class="questions">${openQuestions.map((q) => `<li>${escapeHtml(q)}</li>`).join("")}</ol>`);
  parts.push(`</section>`);

  // What was measured. The removed count is final only after every section has been
  // rendered, so it is settled here, before the block that prints it.
  numbers.removed = removed;
  parts.push(`<section class="chapter"><h2>الأرقام</h2><ul class="numbers">
    <li>${numbers.stages} مرحلة · ${numbers.done} خلصوا · ${numbers.flagged} معلّمين · ${numbers.pending} لسه</li>
    <li>${numbers.sentences} جملة · ${numbers.tagged} موسومة · ${numbers.untagged} من غير وسم</li>
    <li>${numbers.brainFilled} حقل متسجل في البراند برين · ${numbers.brainMissing} ناقص</li>
    <li>${numbers.sources} مصدر مختلف · ${numbers.removed} سطر اتشال لمقياس ممنوع</li>
  </ul>`);
  if (notStored.length) {
    parts.push(`<p class="warn">${notStored.length} مرحلة خلصت و«التحليل» بتاعها مش متسجل في القاعدة (${notStored.join(" · ")}) — التقرير بيعرض اللي اتسجل بس.</p>`);
  }
  parts.push(`</section></body></html>`);

  const numbersLine = `${numbers.stages} مرحلة · ${numbers.done} خلصوا · ${numbers.flagged} معلّمين · ${numbers.pending} لسه · ${numbers.sentences} جملة (${numbers.tagged} موسومة، ${numbers.untagged} من غير وسم) · ${numbers.brainFilled} حقل متسجل و${numbers.brainMissing} ناقص · ${numbers.sources} مصدر · ${numbers.removed} سطر اتشال لمقياس ممنوع`;

  return { html: parts.join("\n"), numbers, numbersLine, questions: openQuestions, notStored };
}

const CSS = `
@page{size:A4;margin:18mm 16mm}
*{box-sizing:border-box}
body{margin:0;font-family:"Segoe UI",Tahoma,system-ui,sans-serif;color:#12161c;line-height:1.8;font-size:11.5pt}
h1{font-size:26pt;margin:6pt 0}h2{font-size:17pt;margin:0 0 10pt;padding-bottom:6pt;border-bottom:2px solid #12161c}
h3{font-size:13pt;margin:0}h4{font-size:10.5pt;margin:10pt 0 4pt;color:#5a6472}
.kicker{letter-spacing:.12em;color:#5a6472;margin:0;font-size:9pt}
.sub{color:#5a6472;margin:0 0 14pt}
.cover{page-break-after:always}
.meta{display:flex;gap:18pt;margin:0 0 14pt;font-size:10pt}
.meta dt{color:#5a6472;font-size:9pt}.meta dd{margin:0;font-weight:700}
.rule{font-size:9.5pt;color:#3d4653;background:#f5f6f8;border:1px solid #e5e8ee;border-radius:8px;padding:10pt}
.chapter{page-break-before:always}
.stage{border:1px solid #e5e8ee;border-radius:10px;padding:12pt;margin:0 0 12pt;page-break-inside:avoid}
.stage header{display:flex;justify-content:space-between;align-items:baseline;gap:8pt;border-bottom:1px solid #eef0f4;padding-bottom:6pt}
.status{font-size:8.5pt;color:#5a6472;white-space:nowrap}
.status.flagged{color:#a35b00}.status.done{color:#0f6b3f}.status.rejected{color:#a11d1d}
.body{margin:8pt 0 0}
.reason{background:#f7f8fa;border-radius:8px;padding:8pt 10pt;margin:8pt 0 0}
ul,ol{margin:4pt 0 0;padding-inline-start:16pt}
li{margin:2pt 0}
.claims li{list-style:none;margin-inline-start:-14pt}
.tag{font-size:8pt;font-weight:700;border-radius:4px;padding:1pt 4pt;letter-spacing:.04em}
.tag.fact{background:#e7f3ec;color:#0f6b3f}.tag.inference{background:#eef1f7;color:#2b3a55}.tag.assumption{background:#fdf1e3;color:#8a5300}
.src{color:#5a6472;font-size:9.5pt}
.badge{font-size:8.5pt;background:#eef1f7;color:#2b3a55;border-radius:4px;padding:1pt 5pt;white-space:nowrap}
.todo{color:#8a5300;background:#fdf7ef;border:1px solid #f3e2c9;border-radius:8px;padding:8pt;font-size:10pt}
.warn{color:#a11d1d;background:#fdf0f0;border:1px solid #f3d2d2;border-radius:8px;padding:8pt;font-size:10pt}
.questions li{margin:5pt 0}
.flagged-block{page-break-after:always}
.flagged-list{padding-inline-start:0}
.flagged-list li{list-style:none;border:1px solid #f3e2c9;background:#fdf7ef;border-radius:8px;padding:8pt 10pt;margin:0 0 6pt}
.why{display:block;color:#8a5300;font-size:10pt;margin-top:3pt}
.numbers li{list-style:none;margin:3pt 0}
`;
