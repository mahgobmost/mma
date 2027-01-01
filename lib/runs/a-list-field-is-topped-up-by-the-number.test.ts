// «cta_library_short: 1 نداء — المكتبة لازم ٦ على الأقل» — التعليمة بتطلب ستة، والموديل بيكتب واحد
// ويسكت. الطلب التصحيحي بيقول «كمّل» فيرجّع واحد تاني. اللي بيفرق إننا نطلب **العناصر الناقصة بعددها**.
//
// والقاعدة الأوسع: كل حقل ليستة هيفشل بنفس الطريقة، واحد ورا التاني — فالكوتة معلنة في مكان واحد
// والمحرك بيقراها.
import { describe, expect, it } from "vitest";
import { LIST_QUOTAS, listValueOf, linesFromText, withListValue } from "./execute";

describe("حقل الليستة بيتكمّل بالعدد", () => {
  it("الكوتة معلنة للحقلين اللي بيفشلوا فعلًا", () => {
    const quotas = LIST_QUOTAS.agent_11 ?? [];
    expect(quotas.find((q) => q.field === "messaging.cta_library")?.min).toBe(6);
    expect(quotas.find((q) => q.field === "messaging.faq")?.min).toBe(5);
  });

  it("بيقرا السطور من نص أو من مصفوفة", () => {
    const fromText = { brand_brain_updates: [{ field: "messaging.faq", value: "سؤال ← رد\nسؤال ٢ ← رد ٢" }] };
    expect(listValueOf(fromText, "messaging.faq")).toHaveLength(2);
    const fromArray = { brand_brain_updates: [{ field: "messaging.faq", value: ["أ", "ب", "ج"] }] };
    expect(listValueOf(fromArray, "messaging.faq")).toEqual(["أ", "ب", "ج"]);
    expect(listValueOf({ brand_brain_updates: [] }, "messaging.faq")).toEqual([]);
  });

  it("وبيكتب السطور في نفس الحقل، وبيضيفه لو مش موجود", () => {
    const written = withListValue({ brand_brain_updates: [{ field: "messaging.faq", value: "قديم" }] }, "messaging.faq", ["أ", "ب"]) as { brand_brain_updates: Array<{ field: string; value: string }> };
    expect(written.brand_brain_updates[0]!.value).toBe("أ\nب");
    const added = withListValue({ brand_brain_updates: [] }, "messaging.cta_library", ["ج"]) as { brand_brain_updates: Array<{ field: string }> };
    expect(added.brand_brain_updates[0]!.field).toBe("messaging.cta_library");
  });

  it("والرد النصي بيتحوّل سطور من غير أسوار ولا ترقيم", () => {
    const text = "```\n1. اطلبي دلوقتي ← إنستجرام ← واعي بالمشكلة\n- خديها بكرة ← واتساب ← بيفكر\n```";
    const lines = linesFromText(text);
    expect(lines).toHaveLength(2);
    expect(lines[0]!.startsWith("اطلبي")).toBe(true);
    expect(lines[1]!.startsWith("خديها")).toBe(true);
  });

  it("والمحرك بيطلب الناقص بعددهم، قبل أي محاولة تصحيح", () => {
    const source = require("node:fs").readFileSync(require("node:path").join(process.cwd(), "lib/runs/execute.ts"), "utf8") as string;
    expect(source).toContain("const need = quota.min - lines.length");
    expect(source).toContain("اكتب ${need} ${quota.unit}");
    // قبل النداء الأدنى، وبعد الـparse.
    const engineAt = source.indexOf("const need = quota.min - lines.length");
    const minimalAt = source.indexOf("المخرج السابق مش JSON. رجّع كائن JSON واحد صغير");
    expect(engineAt).toBeLessThan(minimalAt);
  });
});
