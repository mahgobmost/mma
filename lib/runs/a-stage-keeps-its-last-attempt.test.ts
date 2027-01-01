// «المرحلة المرفوضة بتفقد نصها وسببها بعد أول تحديث للصفحة» — العيب اللي خلّى كل تحسين في الوكيل يتعرف بالعمى.
// المرحلة المرفوضة أو الموقوفة أو الفاشلة لازم تسيب آخر محاولة: النص، والسبب، والوقت.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hasAttempt, lastAttempt } from "./attempts";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");
const state = readFileSync(join(process.cwd(), "app/api/runs/state/route.ts"), "utf8");
const screen = readFileSync(join(process.cwd(), "components/start-run.tsx"), "utf8");

describe("المرحلة بتحتفظ بآخر محاولة", () => {
  it("النص اللي كتبه الموديل بيتحفظ زي ما هو", () => {
    const attempt = lastAttempt({ status: "needs_retry", output: { summary: "  محافظ: لـ…  " } }, "no_tradeoff: مفيش مقايضة");
    expect(attempt.body).toBe("محافظ: لـ…");
    expect(attempt.reason).toBe("no_tradeoff: مفيش مقايضة");
  });

  it("الرد اللي مافهمش بيتحفظ خام بدل ما يضيع", () => {
    const attempt = lastAttempt({ status: "failed", raw: '{"summary":"نص اتقطع' }, "invalid_output: الرد مش JSON");
    expect(attempt.body).toBe('{"summary":"نص اتقطع');
    expect(hasAttempt(attempt)).toBe(true);
  });

  it("summary فاضي بيرجع للرد الخام، مش لصف فاضي", () => {
    const attempt = lastAttempt({ status: "needs_retry", output: { summary: "   " }, raw: "نص خام" }, "سبب");
    expect(attempt.body).toBe("نص خام");
  });

  it("القوايم بترجع فاضية لو مفيش، والفاضي بيتشال", () => {
    const attempt = lastAttempt({ output: { summary: "س", missing_information: ["", "بلد"], recommendations: null } }, "سبب");
    expect(attempt.missing).toEqual(["بلد"]);
    expect(attempt.recommendations).toEqual([]);
    expect(attempt.assumptions).toEqual([]);
  });

  it("السبب بيتحفظ بالحرف اللي المستخدم شافه", () => {
    const message = "المخرج مش مقبول: no_tradeoff ( مفيش ذكر للمقايضة — إيه اللي بنتنازل عنه عشان نملك التموضع.)";
    expect(lastAttempt({ status: "needs_retry" }, message).reason).toBe(message);
  });
});

describe("ومفيش مسار بيرمي محاولة من غير ما يحفظها", () => {
  it("كل قفل لمرحلة «موقوفة» بيسجّل سببها معاها", () => {
    const closings = route.match(/status: "flagged"/g) ?? [];
    const reasons = route.match(/last_error:/g) ?? [];
    expect(closings.length).toBeGreaterThan(0);
    expect(reasons.length).toBeGreaterThanOrEqual(closings.length);
  });

  it("والمسار اللي بيقفل المرحلة بيكتب آخر محاولة قبلها", () => {
    expect(route).toContain("lastAttempt(");
    expect(route).toContain("keepLastAttempt(");
    // الكتابة على `stage_outputs` لازم تقرا الصف اللي رجع: الرفض بيرجع صفر صفوف من غير خطأ.
    expect(route).toMatch(/from\("stage_outputs"\)[\s\S]{0,600}onConflict: "run_stage_id"[\s\S]{0,200}\.select\("id"\)/);
  });

  it("والشاشة بتقرا السبب من القاعدة، مش من رد ضاع", () => {
    expect(state).toContain("last_error");
    expect(state).toContain("stopped");
    expect(screen).toContain("body.stopped");
  });
});
