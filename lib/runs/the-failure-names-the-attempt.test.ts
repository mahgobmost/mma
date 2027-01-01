// «حقل مطلوب ناقص (business_goal) · (reasoning) · …» — ورد الموديل كان كامل: 5,561 حرف، ١٣ حقل،
// `validateOutput` بتقول `ok: true`. الرسالة كانت بتوصف **محاولة الإنقاذ الأخيرة** (كائن 435 حرف فيه
// summary وfacts وبس)، لأن الرد التصحيحي اللي مش JSON كان بياخد مكان الكائن السليم ويرميه.
//
// القاعدة: رسالة الفشل تسمّي المحاولة اللي فشلت ومين رفضها — مش آخر محاولة في السلسلة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const execute = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");

describe("الفشل بيسمّي المحاولة", () => {
  it("السجل بيقول مين رفض الرد", () => {
    expect(execute).toContain("rejectedBy");
    expect(execute).toContain('rejected: by=${rejectedBy}');
    // التلاتة اللي بيقروا الرد، كل واحد باسمه.
    expect(execute).toContain('"validate"');
    expect(execute).toContain('"selftest"');
    expect(execute).toContain('"stage_rules"');
  });

  it("ورد التصحيح اللي مش JSON ماياخدش مكان رد سليم", () => {
    expect(execute).toContain("const beforeRepair = parsed;");
    expect(execute).toContain("parsed = repaired ?? beforeRepair;");
    expect(execute).toContain("kept_previous=");
  });

  it("ومحاولة الإنقاذ الأخيرة مابترسمش رسالة الفشل لو فيه كائن أحسن منها", () => {
    // النداء الأدنى بيشتغل بس لما مفيش كائن خالص.
    const minimalAt = execute.indexOf("المخرج السابق مش JSON. رجّع كائن JSON واحد صغير");
    expect(minimalAt).toBeGreaterThan(-1);
    const guardAt = execute.lastIndexOf("if (parsed === null) {", minimalAt);
    expect(guardAt).toBeGreaterThan(-1);
  });
});
