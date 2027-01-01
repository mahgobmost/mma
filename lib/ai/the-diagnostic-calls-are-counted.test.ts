// الحارس: نداءات شاشة التشخيص بتتسجل في عدّاد اليوم.
//
// العطل: `/api/ai/check` كان بيسأل البوّابة بعدّاد اليوم، وبيصرف ٣ نداءات بمفاتيح المؤسسة — ومابيكتبش
// حاجة في `stage_calls` ولا `prompt_runs`، والعدّاد بيقرا الاتنين دول بس. يعني الراوت بيعدّي على السقف
// والسقف مش شايفه: أي حلقة عليه بتصرف بلا حد.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const route = readFileSync(join(process.cwd(), "app/api/ai/check/route.ts"), "utf8");

describe("عدّاد نداءات التشخيص", () => {
  it("writes every check it paid for into the ledger the daily counter reads", () => {
    expect(route).toContain('from("prompt_runs")');
    expect(route).toMatch(/const rows = checks\.map/);
  });

  it("says out loud when the ledger write failed instead of pretending it landed", () => {
    expect(route).toContain("recorded = false");
    expect(route).toMatch(/checks,\s*recorded/);
  });
});
