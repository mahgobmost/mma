// «الكوتة خلصت في النص» كانت بتتقال على أي تشغيلة موقوفة، والوقفة الحقيقية كانت حقول ناقصة. السبب واحد
// ومصدره واحد، وممنوع تخمين كوتة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pauseReason } from "./pause-reason";

describe("سبب الوقفة", () => {
  it("حقول ناقصة بتتقال بأسمائها", () => {
    const reason = pauseReason({ status: "paused_approval", flaggedStageNo: 1, flaggedMissing: ["محتاج البلد والمنتج"], flaggedHasOutput: true });
    expect(reason.kind).toBe("needs_input");
    expect(reason.text).toContain("البلد");
    expect(reason.text).not.toContain("الكوتة");
  });

  it("والكوتة بتتقال بس لما المرحلة مالهاش مخرج", () => {
    const reason = pauseReason({ status: "paused_approval", flaggedStageNo: 2, flaggedMissing: null, flaggedHasOutput: false });
    expect(reason.kind).toBe("quota");
  });

  it("ولو السبب مش معروف، بتقول موقوفة وتسمّي المرحلة من غير كوتة", () => {
    const reason = pauseReason({ status: "paused_approval", flaggedStageNo: 3, flaggedMissing: null, flaggedHasOutput: true });
    expect(reason.kind).toBe("unknown");
    expect(reason.text).not.toContain("الكوتة");
    expect(reason.text).toContain("3");
  });

  it("و/outputs بيقرا السبب من الدالة، مش من نص ثابت", () => {
    const ui = readFileSync(join(process.cwd(), "components/outputs/run-outputs.tsx"), "utf8");
    expect(ui).toContain("pauseReason(");
    expect(ui).not.toContain("الكوتة خلصت في النص — الاستئناف");
  });

  it("وعدّاد «خلصت» بيعدّ اللي عدّى، والفشل بيتقال لوحده", () => {
    // العدّ بقى في دالة واحدة (`runVerdict`) عشان القايمة والبانر والعدّاد مايختلفوش.
    const verdict = readFileSync(join(process.cwd(), "lib/runs/run-verdict.ts"), "utf8");
    expect(verdict).toContain('status === "done"');
    expect(verdict).toContain('status === "rejected"');
    const ui = readFileSync(join(process.cwd(), "components/outputs/run-outputs.tsx"), "utf8");
    expect(ui).toContain("runVerdict(");
  });
});

describe("الحقول الناقصة توصل للشاشة", () => {
  it("راوت الحالة بيقرا id المرحلة، وإلا قايمة الموقوفة بتبقى فاضية", () => {
    const state = readFileSync(join(process.cwd(), "app/api/runs/state/route.ts"), "utf8");
    expect(state).toContain('select("id,stage_no,status")');
    expect(state).toContain("needsInput");
  });
});

describe("موقوفة مش فاشلة", () => {
  it("المرحلة اللي وقفت وليها مخرج اسمها «موقوفة»، و«فشلت» للحالة اللي مالهاش مخرج", () => {
    const ui = readFileSync(join(process.cwd(), "components/outputs/run-outputs.tsx"), "utf8");
    expect(ui).toContain('flagged: "موقوفة"');
    expect(ui).toContain('rejected: "فشلت"');
    // السطر اللي بيعدّ بقى من `runVerdict`: «موقوفة ومعاها مخرج» منفصلة عن «خلصت».
    const verdict = readFileSync(join(process.cwd(), "lib/runs/run-verdict.ts"), "utf8");
    expect(verdict).toContain("موقوفة ومعاها مخرج");
  });
});

describe("السبب المحفوظ على الصف", () => {
  it("بيتقال زي ما هو بدل «السبب مش مسجّل»", () => {
    const reason = pauseReason({
      status: "failed",
      flaggedStageNo: 5,
      flaggedMissing: null,
      flaggedHasOutput: true,
      flaggedError: "المخرج مش مقبول: tagline_missing ( مفيش messaging.tagline )",
    });
    expect(reason.text).toContain("tagline_missing");
    expect(reason.text).not.toContain("مش مسجّل");
  });

  it("و/outputs بيقرا السبب من صف المرحلة", () => {
    const ui = readFileSync(join(process.cwd(), "components/outputs/run-outputs.tsx"), "utf8");
    expect(ui).toContain("last_error");
    expect(ui).toContain("flaggedError");
  });
});
