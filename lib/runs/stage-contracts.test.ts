// Every stage has a written order, a by-the-letter output that passes it, and an output that
// breaks exactly one rule and is refused.
//
// Why this file exists: stage 18 was refused twenty-eight times and the reason was never
// recorded, so nobody could tell a wrong check from a weak answer. Then seven stages had a
// contract and thirteen had none — a stage with no order is a stage that can return a
// plausible paragraph and be stored as done. Now all twenty are held to the same three tests,
// and the count is printed by the first test so a missing stage is visible, not silent.
import { describe, expect, it } from "vitest";
import { contractInstruction, stageViolations } from "./execute";
import { validateOutput, selfTest } from "./output-contract";
import { compliantOutput, incompleteOutput, FIXTURE_BRAIN, STAGE_AGENTS } from "./fixtures";

describe("every stage from 8 to 27 has an order it can read", () => {
  it("covers all twenty stages, and none is left without an order", () => {
    expect(STAGE_AGENTS).toHaveLength(20);
    for (const agent of STAGE_AGENTS) {
      const contract = contractInstruction(agent);
      expect(contract, agent).toContain("أمر المرحلة");
      expect(contract, agent).toContain("بتاخد:");
      expect(contract, agent).toContain("بتطلّع:");
      expect(contract, agent).toContain("بترفض:");
      // The two states every stage shares, in the words the run screen uses.
      expect(contract, agent).toContain("معلّم للمراجعة");
      expect(contract, agent).toContain("بتفشل");
    }
  });
});

describe("a stage that follows its order passes its own checks", () => {
  for (const agent of STAGE_AGENTS) {
    it(`${agent}: the by-the-letter output is accepted`, () => {
      const output = compliantOutput(agent);
      expect(validateOutput(output).errors, agent).toEqual([]);
      expect(selfTest(output).failures, agent).toEqual([]);
      expect(stageViolations(agent, output, FIXTURE_BRAIN), agent).toEqual([]);
    });
  }
});

describe("a stage that breaks its own order is refused", () => {
  for (const agent of STAGE_AGENTS) {
    it(`${agent}: the incomplete output is rejected by the stage's own rule`, () => {
      const output = incompleteOutput(agent);
      // The global contract still passes: what fails is the stage's own rule, not the schema.
      expect(validateOutput(output).errors, agent).toEqual([]);
      expect(stageViolations(agent, output, FIXTURE_BRAIN).length, agent).toBeGreaterThan(0);
    });
  }
});
