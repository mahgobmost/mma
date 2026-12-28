// A stopped run must stay stopped. The stop action has written `canceled` since p80, but nothing
// read that status on the way in: the screen's own loop kept calling `next` and the chain walked on,
// so the cancel lived in the row and nowhere in the path. These tests pin the path.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { advanceRefusal } from "./state-machine";

describe("advanceRefusal", () => {
  it("refuses a canceled run and says why", () => {
    const answer = advanceRefusal("canceled");
    expect(answer.refuse).toBe(true);
    expect(answer.code).toBe("run_canceled");
    expect(answer.message).toContain("اتوقف");
  });

  it("lets every other status through: the refusal is about the cancel, not about caution", () => {
    for (const status of ["queued", "running", "paused_quota", "paused_approval", "done", "failed"]) {
      expect(advanceRefusal(status).refuse).toBe(false);
    }
  });

  it("is the check the run route actually makes before it walks a stage", () => {
    const route = readFileSync(new URL("../../app/api/run/route.ts", import.meta.url), "utf8");
    expect(route).toContain("advanceRefusal(runRow.data.status)");
    expect(route).toContain("run_canceled");
  });
});
