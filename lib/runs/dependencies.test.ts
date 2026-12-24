// The chain may not read forward. This test is the build's refusal: a roster that puts a stage
// before something it reads fails here, not after twenty model calls.
import { describe, expect, it } from "vitest";
import { STAGE_ORDER, STAGE_READS, orderViolations } from "./dependencies";
import { STAGE_AGENTS } from "./fixtures";

describe("the execution order", () => {
  it("runs every stage the roster has, once", () => {
    expect([...STAGE_ORDER].sort()).toEqual([...STAGE_AGENTS].sort());
    expect(new Set(STAGE_ORDER).size).toBe(STAGE_ORDER.length);
  });

  it("never makes a stage read something that runs after it", () => {
    expect(orderViolations()).toEqual([]);
  });

  it("names a broken chain instead of passing it", () => {
    // Brand limits moved after the copy stage: now the copy reads a stage that has not run.
    const broken: string[] = [...STAGE_ORDER].filter((a) => a !== "agent_24");
    broken.splice(broken.indexOf("agent_15") + 1, 0, "agent_24");
    const violations = orderViolations(broken);
    expect(violations.length).toBeGreaterThan(0);
    expect(violations.join(" ")).toContain("agent_24");
  });

  it("knows who each stage reads, and that the first stage reads nothing but the brand brain", () => {
    expect(STAGE_READS.agent_8).toEqual([]);
    for (const [agent, reads] of Object.entries(STAGE_READS)) {
      expect(Array.isArray(reads), agent).toBe(true);
      expect(reads).not.toContain(agent);
    }
  });
});
