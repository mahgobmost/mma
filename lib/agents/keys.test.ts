import { describe, expect, it } from "vitest";
import { agentKeyFor, agentNumberFromKey } from "./keys";

describe("an agent key is its registry number", () => {
  it("builds the key everything else reads", () => {
    expect(agentKeyFor(10)).toBe("agent_10");
    expect(agentKeyFor(26)).toBe("agent_26");
    expect(agentKeyFor(8)).toBe("agent_8");
  });

  it("never produces the offset that mismatched every skill", () => {
    // The seed built `agent_${number - 2}`: prompt 10 became agent_8, the research agent's key, so
    // the positioning agent loaded research skills. This asserts the number is carried, not shifted.
    expect(agentKeyFor(10)).not.toBe("agent_8");
    expect(agentNumberFromKey(agentKeyFor(10))).toBe(10);
  });

  it("reads a number back out of a key, and refuses a key it did not build", () => {
    expect(agentNumberFromKey("agent_9")).toBe(9);
    expect(agentNumberFromKey(" agent_27 ")).toBe(27);
    expect(agentNumberFromKey("agent_")).toBeNull();
    expect(agentNumberFromKey("critic")).toBeNull();
    expect(agentNumberFromKey("agent_0")).toBeNull();
  });

  it("refuses to build a key from a number that is not one", () => {
    expect(() => agentKeyFor(0)).toThrow(/agent_key_bad_number/);
    expect(() => agentKeyFor(-2)).toThrow(/agent_key_bad_number/);
    expect(() => agentKeyFor(2.5)).toThrow(/agent_key_bad_number/);
  });
});
