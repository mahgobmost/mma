// The audit trail: who did what, to which row, and what the row said before.
//
// The spec's audit section lists user, agent, prompt, decision, approval, deletion and version. The
// table has always existed; what was missing is that the events the spec names were never written —
// a prompt version and a deletion left no trace, so "who changed this" had no answer.
//
// A row here is not a log line: it carries the entity, its id, and the state before and after, so the
// answer survives the row itself being deleted.

export type AuditKind = "user" | "agent" | "prompt" | "decision" | "approval" | "deletion" | "version";

export const AUDIT_KINDS: { kind: AuditKind; title: string; recorded: boolean }[] = [
  { kind: "user", title: "مستخدم", recorded: true },
  { kind: "agent", title: "وكيل", recorded: true },
  { kind: "prompt", title: "برومت", recorded: true },
  { kind: "decision", title: "قرار", recorded: true },
  { kind: "approval", title: "موافقة", recorded: true },
  { kind: "deletion", title: "حذف", recorded: true },
  { kind: "version", title: "نسخة", recorded: true },
];

export type AuditRow = {
  workspace_id: string | null;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  before: unknown;
  after: unknown;
};

export type AuditProblem = { code: string; message: string };

/** An action is `entity.verb` (`agent.created`, `prompt.version.created`, `asset.deleted`). */
export function auditProblems(row: Partial<AuditRow>): AuditProblem[] {
  const problems: AuditProblem[] = [];
  const action = (row.action ?? "").trim();
  if (!action) problems.push({ code: "action_missing", message: "الحدث من غير فعل" });
  else if (!/^[a-z][a-z0-9_]*\.[a-z][a-z0-9_.]*$/.test(action)) problems.push({ code: "action_shape", message: `الفعل لازم يكون «الكيان.الحاجة»: ${action}` });
  if (!(row.entity ?? "").trim()) problems.push({ code: "entity_missing", message: "الحدث من غير كيان" });
  return problems;
}

/**
 * A deletion keeps the row's last state in `before`: after the delete there is nothing left to read,
 * so the audit row is the only copy of what was removed.
 */
export function auditRow(input: {
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  actorId?: string | null;
  workspaceId?: string | null;
}): AuditRow {
  return {
    workspace_id: input.workspaceId ?? null,
    actor_id: input.actorId ?? null,
    action: input.action.trim(),
    entity: input.entity.trim(),
    entity_id: input.entityId ?? null,
    before: input.before ?? null,
    after: input.after ?? null,
  };
}

export function deletionRow(entity: string, entityId: string, before: unknown, workspaceId: string | null, actorId: string | null): AuditRow {
  return auditRow({ action: `${entity}.deleted`, entity, entityId, before, actorId, workspaceId });
}

export function versionRow(entity: string, entityId: string, version: number, after: unknown, workspaceId: string | null, actorId: string | null): AuditRow {
  return auditRow({ action: `${entity}.version.created`, entity, entityId, after: { version, ...(typeof after === "object" && after ? after : { value: after }) }, actorId, workspaceId });
}

/** What the trail says, grouped: the screen's summary, and the check that a deletion kept its copy. */
export function auditSummary(rows: AuditRow[]): { total: number; byAction: Record<string, number>; deletionsWithoutBefore: number } {
  const byAction: Record<string, number> = {};
  let deletionsWithoutBefore = 0;
  for (const row of rows) {
    byAction[row.action] = (byAction[row.action] ?? 0) + 1;
    if (row.action.endsWith(".deleted") && (row.before === null || row.before === undefined)) deletionsWithoutBefore += 1;
  }
  return { total: rows.length, byAction, deletionsWithoutBefore };
}
