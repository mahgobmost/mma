import { describe, expect, it } from "vitest";
import { AUDIT_KINDS, auditProblems, auditRow, auditSummary, deletionRow, versionRow } from "./events";

describe("an audit row", () => {
  it("needs an entity.verb action and an entity", () => {
    expect(auditProblems({ action: "agent.created", entity: "agent_definition" })).toEqual([]);
    expect(auditProblems({ action: "", entity: "" }).map((p) => p.code)).toEqual(["action_missing", "entity_missing"]);
    expect(auditProblems({ action: "created", entity: "agent" }).map((p) => p.code)).toContain("action_shape");
  });

  it("keeps the actor and the workspace, or says they are unknown", () => {
    const row = auditRow({ action: "agent.created", entity: "agent_definition", entityId: "a1", actorId: "u1", workspaceId: "w1" });
    expect(row).toEqual({ workspace_id: "w1", actor_id: "u1", action: "agent.created", entity: "agent_definition", entity_id: "a1", before: null, after: null });
    expect(auditRow({ action: "x.y", entity: "z" }).actor_id).toBeNull();
  });

  it("keeps the last state of a deleted row, because nothing else will", () => {
    const row = deletionRow("agent_definition", "a1", { key: "agent_99", name: "قديم" }, "w1", "u1");
    expect(row.action).toBe("agent_definition.deleted");
    expect(row.before).toEqual({ key: "agent_99", name: "قديم" });
  });

  it("records a new prompt version with its number", () => {
    const row = versionRow("prompt", "p1", 3, { source_text: "نص" }, "w1", "u1");
    expect(row.action).toBe("prompt.version.created");
    expect(row.after).toEqual({ version: 3, source_text: "نص" });
  });
});

describe("the trail", () => {
  it("has the seven kinds the spec names, all recorded", () => {
    expect(AUDIT_KINDS.map((k) => k.kind)).toEqual(["user", "agent", "prompt", "decision", "approval", "deletion", "version"]);
    expect(AUDIT_KINDS.every((k) => k.recorded)).toBe(true);
  });

  it("counts actions and catches a deletion that forgot its copy", () => {
    const rows = [
      auditRow({ action: "agent.created", entity: "agent_definition" }),
      deletionRow("agent_definition", "a1", { key: "agent_99" }, "w1", "u1"),
      deletionRow("asset", "b1", null, "w1", "u1"),
    ];
    const summary = auditSummary(rows);
    expect(summary.total).toBe(3);
    expect(summary.byAction["agent_definition.deleted"]).toBe(1);
    expect(summary.deletionsWithoutBefore).toBe(1);
  });
});
