import { describe, expect, it } from "vitest";
import { eventForStage, notify, titleFor } from "./notify";

describe("which stage outcomes are worth a notification", () => {
  it("a rejected stage is a QA failure", () => {
    expect(eventForStage("rejected", 12, "agent_11")).toBe("qa_failed");
  });

  it("a flagged stage waits for a person", () => {
    expect(eventForStage("flagged", 9, "agent_9")).toBe("approval_needed");
  });

  it("an ordinary done stage says nothing", () => {
    expect(eventForStage("done", 9, "agent_9")).toBeNull();
  });

  it("the positioning gate is an approval even when it passed", () => {
    expect(eventForStage("done", 10, "agent_10")).toBe("approval_needed");
  });
});

describe("the title names the stage in the owner's language", () => {
  it("carries the number and the agent so a person can find it", () => {
    expect(titleFor("qa_failed", 12, "agent_11")).toContain("12");
    expect(titleFor("qa_failed", 12, "agent_11")).toContain("agent_11");
  });
});

describe("writing the feed row", () => {
  const fake = (error: { message: string } | null) => ({
    from: () => ({ insert: async () => ({ error }) }),
  });

  it("reports success", async () => {
    const result = await notify(fake(null), {
      workspaceId: "w", organizationId: "o", projectId: "p", userId: "u",
      event: "run_finished", title: "خلص",
    });
    expect(result.ok).toBe(true);
  });

  it("reports a failure instead of throwing, because the run matters more", async () => {
    const result = await notify(fake({ message: "rls" }), {
      workspaceId: "w", organizationId: "o", projectId: "p", userId: "u",
      event: "run_finished", title: "خلص",
    });
    expect(result).toEqual({ ok: false, error: "rls" });
  });
});
