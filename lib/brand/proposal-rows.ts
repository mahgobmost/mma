// What an autofill run is allowed to claim it did.
//
// The screen used to print two numbers that could disagree: "اتعمد تلقائيًا 7" next to "مقترحات
// مكتوبة 1". Both were counted in different places, so a failed row insert left the brain written
// and the proposal missing. Here the two counters are derived from the same list of attempts, and an
// approved row carries the decision it claims — the database refuses an `approved` row without a
// decider, and this builder is what keeps the insert from tripping that rule.
export type AutofillAttempt = {
  field: string;
  wroteBrain: boolean;
  wroteRow: boolean;
  autoApproved: boolean;
  error?: string;
};

export type ProposalRowInput = {
  workspaceId: string;
  organizationId: string;
  projectId: string;
  field: string;
  value: unknown;
  tag: "FACT" | "INFERENCE" | "ASSUMPTION";
  source: string | null;
  rationale: string | null;
  proposedBy: string;
  approved: boolean;
  decidedBy: string | null;
  decidedAt: string;
};

/** The exact row we insert. An approved row names its decider; a pending one names nobody. */
export function buildProposalRow(input: ProposalRowInput) {
  return {
    workspace_id: input.workspaceId,
    organization_id: input.organizationId,
    project_id: input.projectId,
    run_id: null,
    run_stage_id: null,
    field: input.field,
    value: input.value,
    tag: input.tag,
    source: input.source,
    rationale: input.rationale,
    proposed_by: input.proposedBy,
    status: input.approved ? ("approved" as const) : ("pending" as const),
    decided_by: input.approved ? input.decidedBy : null,
    decided_at: input.approved ? input.decidedAt : null,
  };
}

/** One source of truth for the three numbers the report prints. */
export function countAutofill(attempts: AutofillAttempt[]) {
  const written = attempts.filter((a) => a.wroteRow).length;
  const autoApproved = attempts.filter((a) => a.wroteRow && a.autoApproved && a.wroteBrain).length;
  return {
    written,
    autoApproved,
    pendingReview: written - autoApproved,
    failures: attempts.filter((a) => !a.wroteRow || (a.autoApproved && !a.wroteBrain)),
  };
}
