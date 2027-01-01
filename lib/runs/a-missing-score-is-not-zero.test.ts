// «0/10» مش تقييم — ده حقل رجع فاضي.
//
// اتقاس على الحي: مراحل بتقف على `self_score_floor 0/10`. `Number("")` و`Number(null)` بيرجّعوا 0، فالغياب
// كان بيتحول لأسوأ درجة ممكنة، والمرحلة تتعلم «الموديل قيّم شغله صفر» وهي ما قيّمتش، والرن يقف عند المرحلة
// العاشرة مهما اتعمل. الغياب بيتسجل `null` («مش متقيّم»)، والصفر الحقيقي بيفضل صفر.
import { describe, expect, it } from "vitest";
import { selfScoreOf, selfScorePercent } from "@/lib/runs/self-score";
import { selfScoreFloor } from "@/lib/runs/execute";

describe("قراية درجة الوكيل لنفسه", () => {
  it("حقل فاضي أو ناقص = مش متقيّم، مش صفر", () => {
    expect(selfScoreOf({ quality_score: "" })).toBeNull();
    expect(selfScoreOf({ quality_score: null })).toBeNull();
    expect(selfScoreOf({ quality_score: undefined })).toBeNull();
    expect(selfScoreOf({})).toBeNull();
    expect(selfScoreOf(null)).toBeNull();
    expect(selfScoreOf({ quality_score: "  " })).toBeNull();
    expect(selfScoreOf({ quality_score: "ممتاز" })).toBeNull();
  });

  it("والأرقام بتتقري زي ما هي", () => {
    expect(selfScoreOf({ quality_score: 0 })).toBe(0);
    expect(selfScoreOf({ quality_score: 7 })).toBe(7);
    expect(selfScoreOf({ quality_score: "8" })).toBe(8);
  });

  it("النسبة `null` لما مفيش تقييم — مش صفر", () => {
    expect(selfScorePercent({ quality_score: "" })).toBeNull();
    expect(selfScorePercent({ quality_score: 7 })).toBe(70);
  });
});

describe("الأرضية بتحكم على تقييم موجود بس", () => {
  it("حقل فاضي مابيعملش أرضية", () => {
    expect(selfScoreFloor({ quality_score: "" } as never)).toBeNull();
    expect(selfScoreFloor({} as never)).toBeNull();
  });

  it("صفر حقيقي بيعمل أرضية، والرسالة بتقول 0", () => {
    const floor = selfScoreFloor({ quality_score: 0 } as never);
    expect(floor).toContain("0/10");
  });

  it("فوق الأرضية مفيش أرضية", () => {
    expect(selfScoreFloor({ quality_score: 9 } as never)).toBeNull();
  });
});
