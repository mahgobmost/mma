// كل محاولة كانت بتبدأ من المرحلة الأولى: الرن اللي بيتقفل `failed` مابيتستأنفش، فالمراحل اللي عدّت
// بتتحرق تاني في كل محاولة. التشغيلة بترجع تكمّل من آخر مرحلة متسجلة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");
const screen = readFileSync(join(process.cwd(), "components/start-run.tsx"), "utf8");

describe("الرن اللي وقف بيكمّل", () => {
  it("الراوت بيقبل رقم رن فاشل ويرجّعه شغال بدل ما يبدأ غيره", () => {
    expect(route).toContain('earlierRow?.status === "failed"');
    expect(route).toContain("resumeRunId = askedRunId");
  });

  it("وبيرجّعه «في الطابور» الأول — القاعدة مابتسمحش بـfailed→running", () => {
    expect(route).toContain('status: "queued", finished_at: null');
    expect(route).not.toContain('update({ status: "running", finished_at: null }).eq("id", askedRunId)');
  });

  it("وبيتأكد إن الرن بتاع نفس المشروع قبل ما يكمّله", () => {
    const at = route.indexOf("earlierRow?.status");
    const before = route.slice(Math.max(0, at - 800), at);
    expect(before).toContain('eq("project_id", projectId)');
  });

  it("والشاشة بتبعت رقم الرن اللي وقفت عليه", () => {
    expect(screen).toContain("continueRunId");
  });
});
