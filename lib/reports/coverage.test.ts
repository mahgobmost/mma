// السطر اللي بيقول على قد إيه من الداتا اتحسب. الاختبارات دي بتمنع الرقم يبان كامل وهو مش كامل.
import { describe, expect, it } from "vitest";
import { coverageLine, coverageParts } from "./coverage";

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

  it("مساحة عمل فوق سقف القراية: السطر مابيقولش «كله»", () => {
    // الداشبورد بيقرا ٥٠٠ صف في المرة (`ORDERS_MAX`) والعدّ بيقول ١٢٠٠ — لو السطر قال «كله» هنا،
    // التاجر بيقرا رقم على ٥٠٠ أوردر ويحسبه على ١٢٠٠.
    const line = coverageLine(500, 1200, "أوردر");
    expect(line.state).toBe("partial");
    expect(line.text).not.toContain("كله");
    expect(line.text).not.toContain("قراهم كلهم");
    expect(line.text).toContain("1,200");
    expect(line.text).toContain("500");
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

  it("أكتر من دفتر: كله لما التلاتة كاملين", () => {
    const line = coverageParts([
      { label: "منتجات", scanned: 600, total: 600 },
      { label: "خيارات", scanned: 1500, total: 1500 },
      { label: "حركة", scanned: 2400, total: 2400 },
    ]);
    expect(line.state).toBe("complete");
    expect(line.text).toContain("1,500");
  });

  it("أكتر من دفتر: الجزئي بيتسمّى باسمه", () => {
    const line = coverageParts([
      { label: "منتجات", scanned: 600, total: 600 },
      { label: "خيارات", scanned: 1000, total: 1500 },
    ]);
    expect(line.state).toBe("partial");
    expect(line.text).toContain("خيارات 1,000 من 1,500");
    expect(line.text).toContain("منتجات 600 من 600");
  });

  it("أكتر من دفتر: عدّ فشل بيتسمّى", () => {
    const line = coverageParts([
      { label: "منتجات", scanned: 600, total: null },
      { label: "حركة", scanned: 100, total: 100 },
    ]);
    expect(line.state).toBe("unmeasured");
    expect(line.text).toContain("منتجات");
  });
});
