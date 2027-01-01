// «٠ مرحلة خلصت من ٠» و«التشغيلة مالهاش مراحل مسجّلة» كانوا بيظهروا في النافذة بين وصول التشغيلات
// ووصول مراحلها — الشاشة تقول للمستخدم إن مفيش شغل وهو موجود. «لسه ماجاش» ≠ «صفر».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const screen = readFileSync(join(process.cwd(), "components/outputs/run-outputs.tsx"), "utf8");

describe("الشاشة بتستنى المراحل", () => {
  it("بتعرف مراحل أي تشغيلة اتقريت", () => {
    expect(screen).toContain("stagesRunId");
    expect(screen).toContain("const stagesReady = stagesRunId === runId;");
  });

  it("والعدّاد والباندل والليستة مايظهروش قبلها", () => {
    expect(screen).toMatch(/description=\{stagesReady \?/);
    expect(screen).toMatch(/\{stagesReady && current && verdict\.label/);
    expect(screen).toMatch(/\{stagesReady && stages\.length === 0/);
  });

  it("والليستة كلها جوّه الشرط", () => {
    expect(screen).toMatch(/\{stagesReady \? stages\.map/);
  });
});
