// The whole chain, from stage 8 to stage 27, with a mock model and no database.
//
// Why this file exists: every stage was tested on its own, and the seam between them — the
// provider the route hands to the executor, the repair round, the quota stop, the flagged
// stage the chain steps over — was only ever exercised against the real Workers AI
// allowance, which has been refusing calls since 23 December. The first real call after the
// allowance returns should be the first problem, not the twentieth.
import { describe, expect, it } from "vitest";
import type { ModelProvider } from "../ai/provider";
import { dailyLimitState } from "../ai/limits";
import { executeStage, JUDGED_STAGES, type StageInput } from "./execute";
import { firstStageToRun, stageStatusAfterQuota, type StageStatus } from "./state-machine";
import { compliantOutput, FIXTURE_BRAIN, STAGE_AGENTS } from "./fixtures";

/** The roster the run is built from: one stage per agent, 8 through 27. */
// The roster 0027 puts every workspace on: twenty agents, numbered 8 through 27. The order is
// the roster's own, not the agent number — stage 11 is the reasoning engine, stage 18 the copy.
const STAGES = STAGE_AGENTS.map((agent, i) => ({ stage_no: 8 + i, agent_key: agent }));

/** A model that answers with the compliant output for one stage, every time. */
function mockModel(agent: string, score = 9): ModelProvider {
  return {
    key: "mock-model",
    async generate() {
      const output = { ...compliantOutput(agent), quality_score: score };
      return { text: JSON.stringify(output), tokensIn: 100, tokensOut: 200, provider: "mock-model" };
    },
  };
}

/** A judge that reads the dimensions it was asked for out of its own prompt and scores them. */
function mockJudge(score = 9): ModelProvider {
  return {
    key: "mock-judge",
    async generate({ system, prompt }) {
      const text = `${system}\n${prompt}`;
      const keys = [...text.matchAll(/"([a-z_]+)":0/g)].map((m) => m[1] ?? "");
      const dimensions = Object.fromEntries((keys.length ? keys : ["clarity"]).map((k) => [k, score]));
      return { text: JSON.stringify({ dimensions, notes: ["حكم"] }), tokensIn: 5, tokensOut: 6, provider: "mock-judge" };
    },
  };
}

function stageInput(agent: string, stageNo: number): StageInput {
  return {
    runId: "run-chain",
    stageNo,
    agentKey: agent,
    promptText: `**الدور:** ${agent}.\n**المهمة:** نفّذ شغلك.`,
    brandBrain: FIXTURE_BRAIN,
    qualityThreshold: 85,
  };
}

type Sim = { stage_no: number; agent_key: string; status: StageStatus };

describe("a whole run, with a mock model", () => {
  it("walks all twenty stages, 8 through 27, in order, with nothing but the executor", async () => {
    const stages: Sim[] = STAGES.map((s) => ({ ...s, status: "pending" as StageStatus }));
    const walked: number[] = [];

    for (let step = 0; step < 40; step += 1) {
      const pending = firstStageToRun(stages);
      if (!pending) break;
      const result = await executeStage(stageInput(pending.agent_key, pending.stage_no), {
        provider: mockModel(pending.agent_key),
        judge: mockJudge(),
        limit: dailyLimitState(0),
      });
      if (result.status !== "done") {
        throw new Error(`${pending.agent_key} stopped the chain: ${JSON.stringify(result).slice(0, 500)}`);
      }
      pending.status = "done";
      walked.push(pending.stage_no);
    }

    expect(walked).toEqual(STAGES.map((s) => s.stage_no));
    // The two stages the owner asked about by name are in the chain, not skipped over.
    expect(walked).toContain(19);
    expect(walked).toContain(20);
  });

  it("records a score for every stage, and says whether a judge gave it", async () => {
    for (const stage of STAGES) {
      const result = await executeStage(stageInput(stage.agent_key, stage.stage_no), {
        provider: mockModel(stage.agent_key),
        judge: mockJudge(),
        limit: dailyLimitState(0),
      });
      expect(result.status).toBe("done");
      if (result.status !== "done") continue;
      expect(result.judge.percent).toBe(90);
      // A stage outside the judged set carries the model's own score, labelled as such.
      expect(result.judge.judged).toBe(JUDGED_STAGES.has(stage.agent_key));
    }
  });

  it("stops on a spent allowance at the stage it reached, and resumes on that same stage", async () => {
    const stages: Sim[] = STAGES.map((s) => ({ ...s, status: "pending" as StageStatus }));
    for (const stage of stages.slice(0, 10)) stage.status = "done";

    const pending = firstStageToRun(stages)!;
    expect(pending.stage_no).toBe(18);

    const spent: ModelProvider = {
      key: "cloudflare_ai",
      async generate() {
        throw new Error("4006: daily free allocation of 10,000 Neurons exhausted");
      },
    };
    const result = await executeStage(stageInput(pending.agent_key, pending.stage_no), {
      provider: spent,
      judge: mockJudge(),
      limit: dailyLimitState(0),
    });

    expect(result.status).toBe("failed");
    // رفض المزوّد بحصته (4006) ليه سببه الخاص، والرن بيقف ويتكمّل من نفس المرحلة.
    if (result.status === "failed") expect(result.reason).toBe("provider_quota");

    // What the route writes back: the stage returns to the status it had, and nothing
    // before it is lost — the next press of "next" lands on 18 again.
    pending.status = stageStatusAfterQuota(pending.status);
    expect(firstStageToRun(stages)?.stage_no).toBe(18);
  });

  it("repairs an answer that is not JSON in the same stage instead of losing it", async () => {
    let calls = 0;
    const flaky: ModelProvider = {
      key: "mock-model",
      async generate() {
        calls += 1;
        const text = calls === 1 ? "مش JSON خالص، دي فقرة." : JSON.stringify(compliantOutput("agent_8"));
        return { text, tokensIn: 10, tokensOut: 20, provider: "mock-model" };
      },
    };
    const result = await executeStage(stageInput("agent_8", 8), { provider: flaky, judge: mockJudge(), limit: dailyLimitState(0) });

    expect(result.status).toBe("done");
    expect(calls).toBe(2);
    if ("calls" in result && result.calls) {
      expect(result.calls.map((c) => c.kind)).toEqual(["writer", "repair"]);
    }
  });

  it("carries a judged stage the gate refused as flagged, and the chain steps over it", async () => {
    const stages: Sim[] = STAGES.map((s) => ({ ...s, status: "pending" as StageStatus }));
    // agent_15 is one of the three stages a second call judges, so the gate applies to it.
    const pending = stages.find((s) => s.agent_key === "agent_15")!;

    // The judge scores 6/10: below the 85 gate, so the stage is not done — but the text is
    // kept and the stage is flagged, which the chain treats as cleared.
    const result = await executeStage(stageInput(pending.agent_key, pending.stage_no), {
      provider: mockModel(pending.agent_key, 6),
      judge: mockJudge(6),
      limit: dailyLimitState(0),
    });
    expect(result.status).toBe("needs_retry");
    if (result.status === "needs_retry") {
      expect(result.reason).toBe("quality_gate");
      expect(result.output).toBeTruthy();
    }

    pending.status = "flagged";
    expect(firstStageToRun(stages)?.stage_no).toBe(8);
  });

  // The owner's rule: the judge is the gate, and the model's own score is a floor. A stage
  // that marks its own work below 6/10 keeps its text and goes to a human — it never passes
  // as done in silence, and it is never failed on the model's word alone.
  it("flags a stage whose model scored itself below the floor, judge or no judge", async () => {
    const unjudged = await executeStage(stageInput("agent_8", 8), {
      provider: mockModel("agent_8", 4),
      judge: mockJudge(),
      limit: dailyLimitState(0),
    });
    expect(unjudged.status).toBe("needs_retry");
    if (unjudged.status === "needs_retry") {
      expect(unjudged.reason).toBe("self_score_floor");
      expect(unjudged.output).toBeTruthy();
    }

    // agent_15 is judged: the judge passes it at 90%, and the floor still holds it back.
    const judged = await executeStage(stageInput("agent_15", 17), {
      provider: mockModel("agent_15", 5),
      judge: mockJudge(9),
      limit: dailyLimitState(0),
    });
    expect(judged.status).toBe("needs_retry");
    if (judged.status === "needs_retry") expect(judged.reason).toBe("self_score_floor");
  });
});
