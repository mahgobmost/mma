// A cookie is a hint, and a hint that points nowhere is dropped.
//
// The reported dead end: a brand-new account with a project and a landing page could not make a product,
// upload an image or publish. All three answered «المتجر ده مش تابع لحسابك» — which was false: the account
// had no shop yet, and nothing said so. The cause is `mma_ws`, which outlives the session that set it, so
// any browser that had been used by another account carried an id the new account could not edit, and the
// write died before the step that would have explained what was missing.
import { describe, expect, it } from "vitest";
import { resolveWorkspace, type Membership } from "./workspace-choice";

const mine: Membership = { workspaceId: "ws-mine", role: "owner" };
const second: Membership = { workspaceId: "ws-second", role: "editor" };
const viewed: Membership = { workspaceId: "ws-viewed", role: "viewer" };

describe("the mma_ws cookie", () => {
  it("is dropped when it names a shop this account has no membership in, and the one shop answers", () => {
    expect(resolveWorkspace({ cookie: "ws-from-another-account", memberships: [mine] })).toEqual({ ok: true, workspaceId: "ws-mine", source: "only" });
  });

  it("answers no_workspace — not a refusal — when the account has no shop at all", () => {
    const answer = resolveWorkspace({ cookie: "ws-from-another-account", memberships: [] });
    expect(answer.ok).toBe(false);
    if (!answer.ok) {
      expect(answer.code).toBe("no_workspace");
      // The sentence has to be the truth, and it has to point at the way out.
      expect(answer.message).toContain("لسه مفيش متجر على حسابك");
      expect(answer.message).toContain("/themes");
      expect(answer.message).not.toContain("مش تابع لحسابك");
    }
  });

  it("still asks which shop when the account has two, instead of picking one for the stale hint", () => {
    const answer = resolveWorkspace({ cookie: "ws-from-another-account", memberships: [mine, second] });
    expect(answer.ok).toBe(false);
    if (!answer.ok) expect(answer.code).toBe("workspace_required");
  });

  it("still refuses when the person picked a shop they only view", () => {
    const answer = resolveWorkspace({ cookie: "ws-viewed", memberships: [mine, viewed] });
    expect(answer.ok).toBe(false);
    if (!answer.ok) expect(answer.code).toBe("workspace_read_only");
  });

  it("counts when it names a shop they may edit", () => {
    expect(resolveWorkspace({ cookie: "ws-second", memberships: [mine, second] })).toEqual({ ok: true, workspaceId: "ws-second", source: "cookie" });
  });
});

describe("the x-workspace-id header", () => {
  it("stays an order: a shop that is not on the account is refused, not ignored", () => {
    const answer = resolveWorkspace({ explicit: "ws-someone-else", cookie: "ws-mine", memberships: [mine] });
    expect(answer.ok).toBe(false);
    if (!answer.ok) {
      expect(answer.code).toBe("workspace_forbidden");
      // And it does not state a fact it cannot know: «not on your account» is what the memberships say.
      expect(answer.message).toContain("مش لاقي المتجر ده على حسابك");
      expect(answer.message).not.toContain("مش تابع لحسابك");
    }
  });

  it("is refused with a different sentence when the shop is theirs to see but not to edit", () => {
    const answer = resolveWorkspace({ explicit: "ws-viewed", memberships: [mine, viewed] });
    expect(answer.ok).toBe(false);
    if (!answer.ok) {
      expect(answer.code).toBe("workspace_read_only");
      expect(answer.message).toContain("مش من حقك تعدّل");
    }
  });
});
