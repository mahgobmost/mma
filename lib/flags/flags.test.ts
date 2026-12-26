import { describe, expect, it } from "vitest";
import { ENFORCED_FLAGS, envBacked, envName, flagDetail, flagEnforced, flagProblems, flagState, readAt, resolveAll, resolveFlag, unenforced, type Flag } from "./flags";

const flags: Flag[] = [
  { key: "beta.landing_editor", default_enabled: false, description: "محرر اللاندنج" },
  { key: "experimental.auto_publish", default_enabled: false, description: "نشر تلقائي" },
  { key: "internal.debug_panel", default_enabled: true, description: "لوحة تصحيح" },
];

describe("resolving a flag", () => {
  it("reads the global default when the organization has no override", () => {
    const result = resolveFlag("internal.debug_panel", flags, [], "org-1");
    expect(result.enabled).toBe(true);
    expect(result.source).toBe("default");
  });

  it("lets an organization override the default", () => {
    const result = resolveFlag("internal.debug_panel", flags, [{ organization_id: "org-1", flag_key: "internal.debug_panel", enabled: false }], "org-1");
    expect(result.enabled).toBe(false);
    expect(result.source).toBe("organization");
  });

  it("ignores another organization's override", () => {
    const result = resolveFlag("beta.landing_editor", flags, [{ organization_id: "org-2", flag_key: "beta.landing_editor", enabled: true }], "org-1");
    expect(result.enabled).toBe(false);
    expect(result.source).toBe("default");
  });

  it("reads an unknown key as off, and says it is unknown", () => {
    const result = resolveFlag("beta.typo", flags, [], "org-1");
    expect(result.enabled).toBe(false);
    expect(result.source).toBe("unknown");
    expect(result.note).toContain("مش مسجّل");
  });

  it("resolves every flag for an organization", () => {
    expect(resolveAll(flags, [], "org-1")).toHaveLength(3);
  });
});

describe("a flag as a promise", () => {
  it("says out loud when nothing in the code reads it", () => {
    const result = resolveFlag("beta.landing_editor", flags, [], "org-1");
    const state = flagState(result);
    expect(state.label).toContain("مش مقروء");
    expect(unenforced(flags)).toHaveLength(3);
  });

  it("names the four settings the code actually reads", () => {
    expect(ENFORCED_FLAGS).toEqual(["gateway_guard", "peer_review", "approval_gates", "framework_reason"]);
  });

  it("shows a read flag and an unread flag differently on the same screen", () => {
    const read = flagDetail(resolveFlag("peer_review", flags, [], "org-1"));
    const unread = flagDetail(resolveFlag("beta.landing_editor", flags, [], "org-1"));
    expect(read.enforced).toBe(true);
    expect(read.readAt).toBe("lib/runs/peer.ts");
    expect(read.envName).toBe("PEER_REVIEW");
    expect(read.unsetDefault).toBe("off");
    expect(read.label).not.toContain("مش مقروء");
    expect(unread.enforced).toBe(false);
    expect(unread.readAt).toBeNull();
    expect(unread.label).toContain("مش مقروء");
  });

  it("says that flipping the row does not change an environment setting", () => {
    const detail = flagDetail(resolveFlag("gateway_guard", flags, [], "org-1"));
    expect(detail.rowControls).toBe(false);
    expect(detail.note).toContain("middleware.ts");
    expect(detail.note).toContain("GATEWAY_GUARD");
  });

  it("marks an unknown key as a warning", () => {
    expect(flagState(resolveFlag("ghost", flags, [], "o")).tone).toBe("warn");
  });
});

describe("one comparison for a data key and its environment name", () => {
  it("matches whatever case the key arrives in", () => {
    expect(flagEnforced("PEER_REVIEW")).toBe(true);
    expect(flagEnforced("peer_review")).toBe(true);
    expect(flagEnforced(" Peer_Review ")).toBe(true);
    expect(flagEnforced("beta.landing_editor")).toBe(false);
  });
  it("turns a data key into the setting the code reads", () => {
    expect(envName("peer_review")).toBe("PEER_REVIEW");
  });
  it("names the file that reads it, or nothing", () => {
    expect(readAt("framework_reason")).toBe("lib/runs/framework-choice.ts");
    expect(readAt("beta.landing_editor")).toBeNull();
  });
  it("knows which keys live in the environment rather than in a row", () => {
    expect(envBacked("approval_gates")).toBe(true);
    expect(envBacked("internal.debug_panel")).toBe(false);
  });
});

describe("registering a flag", () => {
  it("needs a shaped key and a description", () => {
    expect(flagProblems({ key: "beta.new_thing", description: "حاجة" })).toEqual([]);
    expect(flagProblems({ key: "", description: "" }).map((p) => p.code)).toEqual(["key_missing", "description_missing"]);
    expect(flagProblems({ key: "BAD KEY", description: "x" }).map((p) => p.code)).toContain("key_shape");
  });
});
