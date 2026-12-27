import { describe, expect, it } from "vitest";
import { ownsWorkspace, type Caller } from "./workspace-ownership";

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
