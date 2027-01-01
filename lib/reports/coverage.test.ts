// السطر اللي بيقول على قد إيه من الداتا اتحسب. الاختبارات دي بتمنع الرقم يبان كامل وهو مش كامل.
import { describe, expect, it } from "vitest";
import { coverageLine } from "./coverage";

describe("على قد إيه من الداتا", () => {
  it("قرا كل الصفوف: بيقول كله برقمه", () => {
    const line = coverageLine(126, 126);
    expect(line.state).toBe("complete");
    expect(line.text).toContain("126");
    expect(line.text).toContain("كل");
  });

  it("قرا جزء: بيقول المقامين مش واحد", () => {
    const line = coverageLine(1000, 4000);
    expect(line.state).toBe("partial");
    expect(line.text).toContain("4,000");
    expect(line.text).toContain("1,000");
  });

  it("العدّ فشل: «مش عارفين»، مش «كله» ومش صفر", () => {
    const line = coverageLine(500, null);
    expect(line.state).toBe("unmeasured");
    expect(line.text).toContain("مش عارفين");
    // الصفر مش بيظهر كتغطية: صفر معناها «مفيش صفوف»، مش «مش مقاس».
    expect(line.text).not.toContain("0 في الفترة");
  });

  it("القراية أكتر من العدّ (اتشال بين القراءتين): مش بيقول «جزء»", () => {
    // لو قال «جزء» هنا، المستخدم هيدوّر على أرقام ناقصة مش موجودة.
    expect(coverageLine(130, 126).state).toBe("complete");
  });

  it("بيسّمّي الصف باسمه: أوردر في المبيعات مش «صف»", () => {
    expect(coverageLine(126, 126, "أوردر").text).toContain("أوردر");
    expect(coverageLine(10, 20, "أوردر").text).toContain("أوردر");
  });

  it("نافذة فاضية: صفر على صفر = كله، ومفيش لبس", () => {
    const line = coverageLine(0, 0);
    expect(line.state).toBe("complete");
    expect(line.text).toContain("0");
  });
});
