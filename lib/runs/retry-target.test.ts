import { describe, expect, it } from "vitest";
import { pickRetryTarget } from "./retry-target";

const stages = [
  { stage_no: 8, status: "flagged" },
  { stage_no: 9, status: "rejected" },
  { stage_no: 13, status: "needs_user" },
];

describe("pickRetryTarget", () => {
  it("touches only the stage that was named", () => {
    expect(pickRetryTarget(stages, 13)?.stage_no).toBe(13);
    expect(pickRetryTarget(stages, 8)?.stage_no).toBe(8);
  });

  it("returns nothing for a stage that does not exist, instead of falling back to another", () => {
    expect(pickRetryTarget(stages, 99)).toBeUndefined();
  });

  it("without a name, prefers a rejected stage over a flagged one", () => {
    expect(pickRetryTarget(stages)?.stage_no).toBe(9);
    expect(pickRetryTarget([{ stage_no: 1, status: "flagged" }])?.stage_no).toBe(1);
  });
});
