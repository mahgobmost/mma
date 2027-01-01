// «التشغيل خلص ١ مرحلة» وهي واقفة عند ٢ من ٢٠ — والسبب سطر واحد: `continueRunId` كان متعرّف **جوه**
// الحلقة، فكل لفة بترجّعه فاضي. الاستدعاء التاني بيتبعت من غير `runId`، السيرفر بيرد `run_in_progress`،
// والشاشة بتلف ٤٠ مرة على نفس الرد وبعدها تقول «خلص».
//
// القاعدة: الرقم بيتحفظ عبر اللفات، والوقوف بيتقال، والنجاح بيتقال لما السلسلة تخلص فعلًا.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "components/start-run.tsx"), "utf8");

describe("السلسلة بتحفظ رقم تشغيلها", () => {
  it("`continueRunId` بره الحلقة", () => {
    const loopAt = page.indexOf("while (more && rounds < 40)");
    const declAt = page.indexOf("let continueRunId");
    expect(loopAt).toBeGreaterThan(-1);
    expect(declAt).toBeGreaterThan(-1);
    // الإعلان قبل الحلقة، مش جواها.
    expect(declAt).toBeLessThan(loopAt);
    expect(page.slice(loopAt, loopAt + 400)).not.toContain("let continueRunId");
  });

  it("الاستدعاء بيبعت الرقم اللي اتحفظ", () => {
    expect(page).toContain("runId: continueRunId || undefined");
    expect(page).toContain("continueRunId = body.runId");
  });

  it("والوقوف المتكرر بيتقال بدل ما يلف على نفسه", () => {
    expect(page).toContain("stalled");
    expect(page).toContain("stalled >= 5");
  });

  it("و«خلص» مش بتتقال على حلقة وقفت", () => {
    expect(page).toContain("if (last.more === true || (planned > 0 && done < planned))");
    expect(page).toContain("مش خلص");
  });
});
