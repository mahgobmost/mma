import { describe, expect, it } from "vitest";
import { canEditWorkspace, ownsWorkspace, type Caller } from "./workspace-ownership";

const caller: Caller = { userId: "user-1", workspaceIds: ["ws-a"] };

describe("a caller only reads the workspaces they belong to", () => {
  it("accepts their own workspace", () => {
    expect(ownsWorkspace(caller, "ws-a")).toBe(true);
  });

  it("refuses another merchant's workspace", () => {
    // The whole point: a page id from someone else's workspace, put in `?landing=`, reads nothing.
    expect(ownsWorkspace(caller, "ws-b")).toBe(false);
  });

  it("refuses nothing at all rather than treating it as everyone's", () => {
    expect(ownsWorkspace(caller, "")).toBe(false);
    expect(ownsWorkspace(caller, null)).toBe(false);
    expect(ownsWorkspace(caller, undefined)).toBe(false);
  });

  it("refuses when the caller has no workspace", () => {
    expect(ownsWorkspace({ userId: "user-2", workspaceIds: [] }, "ws-a")).toBe(false);
  });

  it("does not read a prefix as the same workspace", () => {
    expect(ownsWorkspace(caller, "ws-a-2")).toBe(false);
    expect(ownsWorkspace(caller, "ws-")).toBe(false);
  });
});

// A viewer is a member: reading is theirs, writing is not. The guard used to answer «is a member» for
// both, so a read-only teammate passed a write check by being on the team.
describe("a viewer reads but does not edit", () => {
  const viewer: Caller = { userId: "user-3", workspaceIds: ["ws-a"], editorWorkspaceIds: [] };
  const owner: Caller = { userId: "user-1", workspaceIds: ["ws-a"], editorWorkspaceIds: ["ws-a"] };

  it("lets a viewer read their shop", () => {
    expect(ownsWorkspace(viewer, "ws-a")).toBe(true);
  });

  it("refuses a viewer's write", () => {
    expect(canEditWorkspace(viewer, "ws-a")).toBe(false);
  });

  it("lets an owner write", () => {
    expect(canEditWorkspace(owner, "ws-a")).toBe(true);
  });

  it("refuses an owner's write in a shop they do not edit", () => {
    expect(canEditWorkspace(owner, "ws-b")).toBe(false);
  });

  it("treats an unknown caller as read-only, not as an editor", () => {
    // A caller built without the editor list (an older call site) must not inherit write rights.
    expect(canEditWorkspace({ userId: "user-4", workspaceIds: ["ws-a"] }, "ws-a")).toBe(false);
    expect(canEditWorkspace(viewer, "")).toBe(false);
    expect(canEditWorkspace(viewer, null)).toBe(false);
  });
});
