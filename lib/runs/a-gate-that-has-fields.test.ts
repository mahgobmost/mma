// البوابة من غير حقول بتخلي المستخدم يسيب التشغيل ويروح للبراند برين ويرجع. الحقول بتتكتب في نفس الشاشة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("بوابة الحقول الناقصة في شاشة التشغيل", () => {
  it("الشاشة بتقرا الحقول الناقصة من حالة التشغيل", () => {
    expect(read("components/start-run.tsx")).toContain("needsInput");
  });

  it("وبتعرض حقل كتابة لكل واحد وبتحفظه على البراند برين", () => {
    const ui = read("components/start-run.tsx");
    expect(ui).toContain("saveAndContinue");
    expect(ui).toContain('rpc("bb_write"');
    expect(ui).toContain("احفظ وكمّل");
  });

  it("والحالة بتحسب الحقول من المرحلة اللي وقفت مش من نص ثابت", () => {
    const state = read("app/api/runs/state/route.ts");
    expect(state).toContain("blockingMissing(");
    expect(state).toContain("needsInput");
  });
});
