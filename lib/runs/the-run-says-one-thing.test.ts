// «شغالة» في القايمة و«التشغيلة ماخلصتش» في البانر على نفس الشاشة — حالتين لحاجة واحدة.
// والحكم بقى واحد: `runVerdict` هو اللي بيولد الاسم والبانر والعدّاد، والعدّاد مابيعدّش المخرج المكتوب
// للمرحلة اللي وقفت كأنه إنجاز.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STALL_MINUTES, runVerdict } from "./run-verdict";

const screen = readFileSync(join(process.cwd(), "components/outputs/run-outputs.tsx"), "utf8");

describe("التشغيلة بتتحكي بحكاية واحدة", () => {
  it("«خلصت» = عدّت، مش ليها مخرج", () => {
    const verdict = runVerdict({
      status: "failed",
      stages: [
        { status: "done", hasOutput: true },
        { status: "done", hasOutput: true },
        { status: "flagged", hasOutput: true },
      ],
    });
    expect(verdict.passed).toBe(2);
    expect(verdict.stoppedWithOutput).toBe(1);
    expect(verdict.line).toContain("2 مرحلة خلصت من 3");
    expect(verdict.line).toContain("1 موقوفة ومعاها مخرج");
  });

  it("رن مكتوب عليه «شغال» ومفيش حركة من مدة = موقوف، مش شغال", () => {
    const quiet = new Date(Date.now() - (STALL_MINUTES + 1) * 60000).toISOString();
    const verdict = runVerdict({ status: "running", stages: [{ status: "running", hasOutput: false }], lastMoveAt: quiet });
    expect(verdict.stalled).toBe(true);
    expect(verdict.label).toBe("موقوفة");
  });

  it("ورن بيتحرك فعلًا بيفضل «شغالة»", () => {
    const verdict = runVerdict({ status: "running", stages: [{ status: "running", hasOutput: false }], lastMoveAt: new Date().toISOString() });
    expect(verdict.stalled).toBe(false);
    expect(verdict.label).toBe("شغالة");
  });

  it("والشاشة بتقرا الحكم الواحد في القايمة والبانر والعدّاد", () => {
    expect(screen).toContain("runVerdict(");
    const uses = screen.match(/verdict\.label/g) ?? [];
    expect(uses.length).toBeGreaterThanOrEqual(2);
    expect(screen).toContain("verdict.line");
    // ومفيش قراية تانية لحالة الرن في القايمة تلف وتدور على الحكم.
    expect(screen).not.toContain("RUN_STATUS[run.status]");
  });
});
