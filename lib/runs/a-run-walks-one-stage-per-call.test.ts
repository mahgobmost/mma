// «Too many subrequests by single Worker invocation» — تشغيلة ٢٠ مرحلة في استدعاء واحد بتخبط السقف في
// النص، والقاعدة مابتتقفلش، فالرن بيفضل «شغال» والمستخدم قدام شاشة معلّقة.
//
// الحل الجذري مش رفع السقف: مرحلة واحدة في الاستدعاء، كل واحدة بتتسجل قبل ما الاستدعاء يرجّع، والقاعدة
// هي مصدر الحقيقة للتقدّم — فاللي بعده بيكمّل من آخر مرحلة متسجّلة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");
const screen = readFileSync(join(process.cwd(), "components/start-run.tsx"), "utf8");

describe("التشغيل ماشي مرحلة في كل استدعاء", () => {
  it("الراوت بيحدد عدد المراحل في الاستدعاء الواحد", () => {
    expect(route).toContain("const stagesPerCall = 1");
  });

  it("وبيرجّع «فيه كمان» مع المرحلة اللي بعدها بدل ما يكمّل في نفس الاستدعاء", () => {
    expect(route).toMatch(/ran >= stagesPerCall[\s\S]{0,400}more: true/);
    expect(route).toContain("nextStageNo");
  });

  it("والمرحلة بتتسجل قبل الخروج — اللي بعده بيكمّل من القاعدة مش من الأول", () => {
    const at = route.indexOf("ran += 1");
    const saved = route.lastIndexOf("stage_outputs", at);
    expect(saved).toBeGreaterThan(0);
  });

  it("والشاشة بتنده الاستدعاء اللي بعده لحد ما يخلص، وبوصل الرن الشغال تكمّله مش تبدأ غيره", () => {
    expect(screen).toContain("body.more === true");
    expect(screen).toContain('body.code === "run_in_progress"');
    // اللقطة اللي كانت بتقفل السلسلة: الرن الشغال بيرجع 409، والكود كان بيعرض خطأ ويرجع بدل ما يكمّل.
    // الحلقة بتكمّل بنفس رقم الرن، والرقم بيتحفظ عبر اللفات — ده اللي بيخلي «continue» تكمّل بدل ما
    // تعيد نفس الاستدعاء من غير رقم (وكانت بتلف ٤٠ مرة وتقول «خلص»).
    const at = screen.indexOf('body.code === "run_in_progress"');
    expect(screen.slice(at, at + 1000)).toContain("continue;");
    expect(screen.slice(at, at + 1000)).toContain("continueRunId = body.runId");
    expect(screen.indexOf("let continueRunId")).toBeLessThan(screen.indexOf("while (more"));
    expect(screen).toMatch(/while \(more/);
  });

  it("ومفيش استدعاء واحد بيحاول يخلص السلسلة كلها", () => {
    expect(route).not.toContain("stagesPerCall = order.length");
  });
});
