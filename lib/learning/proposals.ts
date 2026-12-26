// The learning loop: what the run history says should change, as proposals a person applies.
//
// The spec asks for a loop that learns from results. What it must not become is a system that edits
// its own prompts at night: the product's own rule is that a change to what writes the copy needs a
// human, and a prompt that rewrites itself has no author to ask. So the loop reads what already
// happened — rejected stages, the fields the agents said they were missing, the call outcomes per
// version, the experiment results — and returns proposals. Each one carries the numbers it rests on,
// the action a person takes, and how much data is behind it.
//
// Two rules hold the whole file together:
// - Nothing is proposed without a count. "The prompt is weak" is an opinion; "rejected 3 times out of
//   4 runs" is a finding.
// - A proposal that the data cannot support is not made at all. An experiment below the sample line
//   gets "not enough data, you need N more", never a winner.

import { MIN_CALLS_TO_COMPARE, statsByVersion, type CallRow } from "../agents/version-stats";
import { MIN_IMPRESSIONS_PER_VARIANT, scoreExperiment } from "../ab/score";

export type ProposalKind =
  | "prompt_fix"
  | "brain_gap"
  | "version_winner"
  | "version_untested"
  | "experiment_winner"
  | "experiment_needs_data";

export type Proposal = {
  kind: ProposalKind;
  /** The agent, the field, the version or the experiment this is about. */
  subject: string;
  /** What the data says, with the numbers in the sentence. */
  claim: string;
  /** One line per number, each naming where it came from. */
  evidence: string[];
  /** What a person does. Never something this module does. */
  action: string;
  confidence: "high" | "medium" | "low";
};

export type StageRow = { agent_key: string; status: string; rounds: number };
export type MissingRow = { agent_key: string; items: string[] };
export type VersionRow = { id: string; agent_key: string; created_at: string; is_active?: boolean };
export type ExperimentRow = { id: string; name: string; status: string };
export type VariantRow = { experiment_id: string; label: string; impressions: number; conversions: number };

export type LearningInput = {
  stages: StageRow[];
  /** The `missing_information` each stage reported, already joined to its agent. */
  missing: MissingRow[];
  calls: CallRow[];
  versions: VersionRow[];
  experiments: ExperimentRow[];
  variants: VariantRow[];
  /** Injected so the test does not depend on today's date. */
  now?: Date;
};

const REPEAT_REJECTIONS = 2;
const HIGH_REJECTIONS = 3;
const UNTESTED_AFTER_DAYS = 7;
const VERSION_GAP_POINTS = 10;

function proposalsForRejections(input: LearningInput): Proposal[] {
  const byAgent = new Map<string, { runs: number; rejected: number; exhausted: number }>();
  for (const stage of input.stages) {
    const current = byAgent.get(stage.agent_key) ?? { runs: 0, rejected: 0, exhausted: 0 };
    current.runs += 1;
    if (stage.status === "rejected") current.rejected += 1;
    if (stage.rounds >= 2) current.exhausted += 1;
    byAgent.set(stage.agent_key, current);
  }
  const proposals: Proposal[] = [];
  for (const [agent, counts] of byAgent) {
    const failures = Math.max(counts.rejected, counts.exhausted);
    if (failures < REPEAT_REJECTIONS) continue;
    proposals.push({
      kind: "prompt_fix",
      subject: agent,
      claim: `${agent} اترفض ${counts.rejected} مرة من ${counts.runs} تشغيل، و${counts.exhausted} منها استنفدت المحاولتين.`,
      evidence: [
        `${counts.rejected} مرحلة حالتها rejected — من run_stages`,
        `${counts.exhausted} مرحلة وصلت rounds = 2 — من run_stages`,
        `${counts.runs} تشغيل إجمالي للوكيل`,
      ],
      action: `افتح نص الوكيل ${agent} وأمر مرحلته، وقارنهم بأسباب الرفض في /audit. تعديل البرومت قرارك، مش قرار النظام.`,
      confidence: failures >= HIGH_REJECTIONS ? "high" : "medium",
    });
  }
  return proposals;
}

function proposalsForMissingFields(input: LearningInput): Proposal[] {
  const counts = new Map<string, { times: number; agents: Set<string> }>();
  for (const row of input.missing) {
    for (const item of row.items) {
      const key = item.trim();
      if (!key) continue;
      const current = counts.get(key) ?? { times: 0, agents: new Set<string>() };
      current.times += 1;
      current.agents.add(row.agent_key);
      counts.set(key, current);
    }
  }
  const proposals: Proposal[] = [];
  for (const [field, found] of counts) {
    if (found.times < REPEAT_REJECTIONS) continue;
    proposals.push({
      kind: "brain_gap",
      subject: field,
      claim: `«${field}» اتكتب في missing_information ${found.times} مرة عبر ${found.agents.size} وكيل.`,
      evidence: [
        `${found.times} مرة في stage_outputs.missing`,
        `الوكلاء: ${[...found.agents].sort().join(" · ")}`,
      ],
      action: `املا الحقل «${field}» في البراند برين. لو الحقل مش موجود في الكتالوج أصلاً، ده قرار إضافة قسم — مش تعديل برومت.`,
      confidence: found.agents.size >= 2 ? "high" : "medium",
    });
  }
  return proposals;
}

function proposalsForVersions(input: LearningInput, now: Date): Proposal[] {
  const stats = statsByVersion(input.calls);
  const byId = new Map(stats.map((stat) => [stat.versionId, stat]));
  const proposals: Proposal[] = [];

  const perAgent = new Map<string, VersionRow[]>();
  for (const version of input.versions) {
    const list = perAgent.get(version.agent_key) ?? [];
    list.push(version);
    perAgent.set(version.agent_key, list);
  }

  for (const [agent, versions] of perAgent) {
    const measured = versions
      .map((version) => ({ version, stat: byId.get(version.id) }))
      .filter((entry): entry is { version: VersionRow; stat: NonNullable<ReturnType<typeof byId.get>> } =>
        Boolean(entry.stat) && (entry.stat?.calls ?? 0) >= MIN_CALLS_TO_COMPARE && entry.stat?.okPercent !== null,
      )
      .sort((a, b) => (b.stat.okPercent ?? 0) - (a.stat.okPercent ?? 0));

    const top = measured[0];
    const second = measured[1];
    if (top && second) {
      const gap = Math.round(((top.stat.okPercent ?? 0) - (second.stat.okPercent ?? 0)) * 10) / 10;
      if (gap >= VERSION_GAP_POINTS) {
        proposals.push({
          kind: "version_winner",
          subject: `${agent} · ${top.version.id}`,
          claim: `نسخة ${agent} الأعلى نجحت في ${top.stat.okPercent}% من ${top.stat.calls} نداء، مقابل ${second.stat.okPercent}% للنسخة التانية.`,
          evidence: [
            `${top.stat.okPercent}% نجاح على ${top.stat.calls} نداء — stage_calls`,
            `${second.stat.okPercent}% على ${second.stat.calls} نداء — stage_calls`,
            `الحد الأدنى للمقارنة ${MIN_CALLS_TO_COMPARE} نداء`,
          ],
          action: `افتح /agents وقارن النسختين. لو الأعلى مش هي المفعّلة، فعّلها من هناك — والتفعيل بيتسجل في audit_log.`,
          confidence: gap >= 20 ? "high" : "medium",
        });
      }
    }

    for (const version of versions) {
      const stat = byId.get(version.id);
      if (stat && stat.calls > 0) continue;
      const ageDays = Math.floor((now.getTime() - new Date(version.created_at).getTime()) / 86_400_000);
      if (!Number.isFinite(ageDays) || ageDays < UNTESTED_AFTER_DAYS) continue;
      proposals.push({
        kind: "version_untested",
        subject: `${agent} · ${version.id}`,
        claim: `نسخة ${agent} عندها ${ageDays} يوم ومفيش عليها ولا نداء واحد.`,
        evidence: [`0 نداء على agent_version_id = ${version.id} — stage_calls`, `عمرها ${ageDays} يوم`],
        action: `جرّبها على مرحلة واحدة، أو شيلها. نسخة مش متجرّبة مش نسخة أحسن.`,
        confidence: "low",
      });
    }
  }
  return proposals;
}

function proposalsForExperiments(input: LearningInput): Proposal[] {
  const proposals: Proposal[] = [];
  for (const experiment of input.experiments) {
    const variants = input.variants.filter((variant) => variant.experiment_id === experiment.id);
    if (variants.length === 0) continue;
    const verdict = scoreExperiment(variants.map((variant) => ({ label: variant.label, impressions: variant.impressions, conversions: variant.conversions })));
    if (verdict.status === "winner" && verdict.winner) {
      const winner = verdict.variants.find((variant) => variant.label === verdict.winner);
      proposals.push({
        kind: "experiment_winner",
        subject: experiment.name,
        claim: `التجربة «${experiment.name}» لها فايز: ${verdict.winner} بمعدل ${winner?.rate}%.`,
        evidence: [
          verdict.detail,
          `الحد الأدنى ${MIN_IMPRESSIONS_PER_VARIANT} مشاهدة للنسخة — lib/ab/score.ts`,
        ],
        action: `طبّق محتوى النسخة ${verdict.winner} في البراند برين أو الحملة، وسجّل القرار في التجربة (winner_label).`,
        confidence: "high",
      });
      continue;
    }
    if (verdict.status === "not_enough_data") {
      const thinnest = [...variants].sort((a, b) => a.impressions - b.impressions)[0];
      const missingImpressions = thinnest ? Math.max(0, MIN_IMPRESSIONS_PER_VARIANT - thinnest.impressions) : 0;
      proposals.push({
        kind: "experiment_needs_data",
        subject: experiment.name,
        claim: `التجربة «${experiment.name}» مفيش لها فايز لسه — محتاجة داتا.`,
        evidence: [verdict.detail, thinnest ? `أقل نسخة عندها ${thinnest.impressions} مشاهدة، وناقصها ${missingImpressions}` : "مفيش نسخ"],
        action: `كمّل ترافيك على النسخ لحد ${MIN_IMPRESSIONS_PER_VARIANT} مشاهدة للنسخة. الحكم قبل كده تخمين.`,
        confidence: "low",
      });
    }
  }
  return proposals;
}

/** Every proposal the history supports, ordered by how strong the evidence is. */
export function learningProposals(input: LearningInput): Proposal[] {
  const now = input.now ?? new Date();
  const all = [
    ...proposalsForRejections(input),
    ...proposalsForMissingFields(input),
    ...proposalsForVersions(input, now),
    ...proposalsForExperiments(input),
  ];
  const weight: Record<Proposal["confidence"], number> = { high: 0, medium: 1, low: 2 };
  return all.sort((a, b) => weight[a.confidence] - weight[b.confidence] || a.kind.localeCompare(b.kind) || a.subject.localeCompare(b.subject));
}

export const KIND_LABELS: Record<ProposalKind, string> = {
  prompt_fix: "نص وكيل محتاج مراجعة",
  brain_gap: "حقل ناقص في البراند برين",
  version_winner: "نسخة أثبتت نفسها",
  version_untested: "نسخة مش متجرّبة",
  experiment_winner: "تجربة لها فايز",
  experiment_needs_data: "تجربة محتاجة داتا",
};

export function countByKind(proposals: Proposal[]): Array<{ kind: ProposalKind; label: string; count: number }> {
  return (Object.keys(KIND_LABELS) as ProposalKind[])
    .map((kind) => ({ kind, label: KIND_LABELS[kind], count: proposals.filter((proposal) => proposal.kind === kind).length }))
    .filter((entry) => entry.count > 0);
}
