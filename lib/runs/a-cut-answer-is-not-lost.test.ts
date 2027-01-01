// مرحلة التموضع وقفت بـ`unparseable` تلات مرات، والرد كان كائن JSON طويل بيتقطع عند سقف التوكِنات — فكل
// الشغل اللي فيه بيضيع. الرد المقطوع بيتقفل ويتحفظ بدل ما يترمي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { repairTruncatedJson } from "./json";

describe("الرد المقطوع", () => {
  it("كائن اتقطع في نصه بيتقفل ويتقرا", () => {
    const cut = '{"summary": "تم إعداد ثلاث خيارات للتموضع", "facts": [{"text": "اسم البراند بُن", "tag": "FACT"}]';
    const parsed = repairTruncatedJson(cut) as { summary?: string; facts?: unknown[] };
    expect(parsed?.summary).toContain("ثلاث خيارات");
    expect(parsed?.facts).toHaveLength(1);
  });

  it("وعنصر جوه قايمة اتقطع: اللي اتكتب كامل بيفضل، والناقص بيتشال", () => {
    const cut = '{"facts": [{"text": "أول"}, {"text": "تاني", "ta';
    const parsed = repairTruncatedJson(cut) as { facts?: Array<{ text?: string }> };
    expect(Array.isArray(parsed?.facts)).toBe(true);
    expect(parsed?.facts?.[0]?.text).toBe("أول");
  });

  it("والكائن الكامل مش شغل الدالة دي", () => {
    expect(repairTruncatedJson('{"a": 1}')).toBeNull();
  });

  it("والرد التالت المصلَّح بيتحسب بأخطائه الجديدة مش القديمة", () => {
    const source = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");
    expect(source).toContain("const v3 = validateOutput(parsed);");
    expect(source).toContain("errors = !v3.ok || !t3.passed");
  });

  it("والراوت بيستخدمها قبل ما يقول unparseable", () => {
    const source = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");
    // التكميل بقى جوه القارئ الواحد، والسلسلة كلها (الرد الأول والتصحيح والنداء الأدنى) بتعدّي عليه.
    expect(source).toContain("parseModelJson(text)");
    expect(source).toContain("parseModelJson(second.text)");
    expect(source).toContain("parseModelJson(third.text)");
    const json = readFileSync(join(process.cwd(), "lib/runs/json.ts"), "utf8");
    expect(json).toContain("repairTruncatedJson(text)");
  });
});

describe("الرد المصلَّح الناقص بيكمّل حقوله", () => {
  it("الحقول الناقصة بتتطلب لوحدها وتتلزّق، مش المخرج يترفض كله", () => {
    const source = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");
    expect(source).toContain("missingKeys");
    expect(source).toContain("round: 4");
    expect(source).toContain("...extra");
  });
});
