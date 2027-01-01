// الحارس: محرر مايقدرش يدعي مالك ولا يرقّي حد (ولا نفسه) لدور أعلى منه.
import { describe, expect, it } from "vitest";
import { canChangeRole, canGrantRole, grantableRoles } from "./roles";

describe("who can hand out which role", () => {
  it("an editor cannot invite an owner", () => {
    const verdict = canGrantRole("editor", "owner");
    expect(verdict.ok).toBe(false);
    expect(verdict.message).toContain("مالك");
    expect(verdict.message).not.toContain("403");
  });

  it("an editor can invite an editor or a viewer", () => {
    expect(canGrantRole("editor", "editor").ok).toBe(true);
    expect(canGrantRole("editor", "viewer").ok).toBe(true);
  });

  it("an owner can invite anyone", () => {
    expect(canGrantRole("owner", "owner").ok).toBe(true);
    expect(canGrantRole("owner", "editor").ok).toBe(true);
  });

  it("a viewer can invite nobody", () => {
    expect(canGrantRole("viewer", "viewer").ok).toBe(false);
  });

  it("nobody without a role invites nobody", () => {
    expect(canGrantRole(null, "viewer").ok).toBe(false);
  });

  it("an editor cannot promote anyone above himself, nor touch an owner", () => {
    expect(canChangeRole("editor", "viewer", "owner").ok).toBe(false);
    // الدور الزي دور المحرر مسموح كترقية لبعض (مش أعلى منه).
    expect(canChangeRole("editor", "viewer", "editor").ok).toBe(true);
    expect(canChangeRole("editor", "owner", "viewer").ok).toBe(false);
    expect(canChangeRole("editor", "viewer", "viewer").ok).toBe(true);
  });

  it("the select offers only what the server would accept", () => {
    expect(grantableRoles("editor")).toEqual(["editor", "viewer"]);
    expect(grantableRoles("viewer")).toEqual([]);
  });
});
