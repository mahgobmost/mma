import { describe, expect, it } from "vitest";
import { cookieWorkspace, resolveWorkspace, type Membership } from "./workspace";

// The bug: a person in two shops wrote into whichever membership the database returned first, and a
// viewer wrote at all. Every case below is one of those two.
const owner: Membership = { workspaceId: "ws-owner", role: "owner" };
const editor: Membership = { workspaceId: "ws-editor", role: "editor" };
const viewer: Membership = { workspaceId: "ws-viewer", role: "viewer" };

describe("resolveWorkspace", () => {
  it("uses the shop the screen named, when it is one they may edit", () => {
    expect(resolveWorkspace({ explicit: "ws-editor", memberships: [owner, editor] })).toEqual({ ok: true, workspaceId: "ws-editor", source: "request" });
  });

  it("refuses a shop the person only views instead of quietly writing somewhere else", () => {
    const answer = resolveWorkspace({ explicit: "ws-viewer", memberships: [owner, viewer] });
    expect(answer.ok).toBe(false);
    if (!answer.ok) {
      expect(answer.code).toBe("workspace_read_only");
      expect(answer.status).toBe(403);
    }
  });

  it("refuses a shop that is not theirs", () => {
    const answer = resolveWorkspace({ explicit: "ws-someone-else", memberships: [owner] });
    expect(answer.ok).toBe(false);
    if (!answer.ok) expect(answer.code).toBe("workspace_forbidden");
  });

  it("falls back to the cookie the person picked, and checks it too", () => {
    expect(resolveWorkspace({ cookie: "ws-editor", memberships: [owner, editor] })).toEqual({ ok: true, workspaceId: "ws-editor", source: "cookie" });
    const refused = resolveWorkspace({ cookie: "ws-viewer", memberships: [owner, viewer] });
    expect(refused.ok).toBe(false);
  });

  it("asks which shop instead of taking the first of two", () => {
    const answer = resolveWorkspace({ memberships: [owner, editor] });
    expect(answer.ok).toBe(false);
    if (!answer.ok) {
      expect(answer.code).toBe("workspace_required");
      expect(answer.status).toBe(400);
    }
  });

  it("takes the only editable shop, because one answer is not a guess", () => {
    expect(resolveWorkspace({ memberships: [viewer, editor] })).toEqual({ ok: true, workspaceId: "ws-editor", source: "only" });
  });

  it("refuses when there is nothing editable at all", () => {
    const answer = resolveWorkspace({ memberships: [viewer] });
    expect(answer.ok).toBe(false);
    if (!answer.ok) expect(answer.code).toBe("no_workspace");
    expect(resolveWorkspace({ memberships: [] }).ok).toBe(false);
  });
});

describe("cookieWorkspace", () => {
  it("reads the picked shop out of a Cookie header", () => {
    expect(cookieWorkspace("a=1; mma_ws=ws-editor; b=2")).toBe("ws-editor");
    expect(cookieWorkspace("mma_ws=ws%2Downer")).toBe("ws-owner");
  });

  it("answers nothing when there is no cookie or no header", () => {
    expect(cookieWorkspace(null)).toBeNull();
    expect(cookieWorkspace("a=1")).toBeNull();
    expect(cookieWorkspace("mma_ws=")).toBeNull();
  });
});
