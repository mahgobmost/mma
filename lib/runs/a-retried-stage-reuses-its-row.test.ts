// الحارس: إعادة المرحلة بتحدّث صفها، مش بتحاول تكتب صف تاني بنفس (run_id, stage_no).
//
// العطل: إعادة المحاولة رجّعت الرقم خطوة لورا ودخلت صف جديد — و`run_stages_run_id_stage_no_key` قتلت
// الرن عند المرحلة ٤ برسالة `duplicate key value`. الإصلاح نفسه بقى هو العطل.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");

describe("صف المرحلة في الإعادة", () => {
  it("writes the stage row as an upsert on (run_id, stage_no)", () => {
    expect(route).toContain('{ onConflict: "run_id,stage_no" }');
    expect(route).not.toMatch(/from\("run_stages"\)\s*\n?\s*\.insert\(\{ workspace_id: row\.workspace_id, organization_id: row\.organization_id, run_id: runId, stage_no: stageNo/);
  });

  it("remembers the id it just wrote, so the retry finds the row instead of inserting again", () => {
    expect(route).toContain("stageIdOf.set(stageNo, stageId)");
  });

  it("closes the stages a dead run left open", () => {
    expect(route).toMatch(/\.eq\("run_id", runId\)\s*\n?\s*\.eq\("status", "running"\)/);
  });
});
