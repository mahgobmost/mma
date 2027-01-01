// الوسم والدرجة كانوا بيتحسبوا من شكل المخرج مش من محتواه: جملة «بيانات السوق والجمهور والمنافسين غير
// متوفرة» خدت `FACT` بثقة ١٠٠٪ ومصدرها `company.brand_name`، ومرحلة مخرجها «معنديش بيانات» خدت ١٠/١٠.
// الوسم الغلط أسوأ من مفيش وسم، والدرجة الكاذبة أسوأ من مفيش درجة.
import { describe, expect, it } from "vitest";
import { honestTag, hasRealContent, saysItIsMissing } from "./tag-honesty";
import { stageScore } from "./scoring";
import { planBrainWrites } from "./brain-updates";

describe("الوسم بيعكس مصدر حقيقي", () => {
  it("ادعاء عن الغياب مايتوسمش FACT", () => {
    expect(honestTag("بيانات السوق والجمهور والمنافسين غير متوفرة", "FACT")).toBe("MISSING");
    expect(honestTag("مش معروف تفاصيل الجمهور والفئة", "FACT")).toBe("MISSING");
    expect(honestTag("no data about competitors", "FACT")).toBe("MISSING");
  });

  it("والحقيقة الحقيقية تفضل FACT", () => {
    expect(honestTag("متجر ملابس أطفال في القاهرة", "FACT")).toBe("FACT");
    expect(honestTag("حضور ١٢ ألف متابع على إنستجرام", "FACT")).toBe("FACT");
  });

  it("الوسم اللي مش معروف يبقى استنتاج، والاستنتاج مايتغيرش", () => {
    expect(honestTag("طلب عالي", "GUESS")).toBe("INFERENCE");
    expect(honestTag("الطلب غالبًا عالي", "INFERENCE")).toBe("INFERENCE");
    expect(honestTag("بيانات السوق غير متوفرة", "ASSUMPTION")).toBe("ASSUMPTION");
  });

  it("الجملة الفاضية مش ادعاء غياب", () => {
    expect(saysItIsMissing("")).toBe(false);
    expect(saysItIsMissing(null)).toBe(false);
  });

  it("والتطبيق على البراند برين بيهبط الوسم مش بيرميه", () => {
    const plan = planBrainWrites([{ field: "market.demand", value: "بيانات السوق غير متوفرة", tag: "FACT" }], []);
    expect(plan.writes).toHaveLength(1);
    expect(plan.writes[0]!.tag).toBe("MISSING");
  });
});

describe("الدرجة على وجود محتوى فعلي", () => {
  it("مخرج «مفيش بيانات» مايتحسبش نجاح مهما قال المحكّم", () => {
    expect(stageScore(100, { summary: "معنديش بيانات عن السوق", facts: [] })).toBeNull();
    expect(stageScore(100, { summary: "مفيش بيانات", claims: [] })).toBeNull();
  });

  it("مخرج فاضي مايتحسبش نجاح", () => {
    expect(stageScore(100, { summary: "", facts: [] })).toBeNull();
    expect(stageScore(100, null)).toBeNull();
  });

  it("المخرج اللي فيه شغل بياخد درجته", () => {
    expect(stageScore(80, { summary: "بناء خيارات التموضع", facts: ["ثلاثة خيارات"] })).toBe(8);
    // مخرج من غير ولا ادعاء: سقفه ٥ مهما قال المحكّم — «هبني التلات خيارات» من غير ما يسمّيهم شغل وصفي.
    expect(stageScore(65, { summary: "تحليل الجمهور", facts: [] })).toBe(5);
    expect(stageScore(90, { summary: "تموضع", facts: ["خيار أول"], missing_information: ["البلد"] })).toBe(5);
  });

  it("والقص عند الحدين زي ما كان", () => {
    expect(stageScore(140, { summary: "شغل", facts: [1] })).toBe(10);
    expect(stageScore(-5, { summary: "شغل", facts: [1] })).toBe(0);
    expect(stageScore(85)).toBe(8.5);
  });

  it("ومخرج فيه ادعاء واحد حقيقي يبقى محتوى حتى لو الجسم قصير", () => {
    expect(hasRealContent({ summary: "", facts: [{ text: "سعر ٢٠٠ جنيه" }] })).toBe(true);
  });
});
