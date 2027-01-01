// الحارس: مفيش رقم بنداء «إيراد» وهو مش صافي.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MONEY_LABELS, moneyLabel, moneyNote, type MoneyFigure } from "./money-labels";

describe("أسماء الفلوس", () => {
  it("الأربعة بأسمائهم", () => {
    expect(moneyLabel("ordersValue")).toBe("قيمة الأوردرات");
    expect(moneyLabel("collected")).toBe("الفلوس اللي دخلت");
    expect(moneyLabel("refunded")).toBe("المرتجع");
    expect(moneyLabel("net")).toBe("الصافي");
  });

  it("مفيش اسم منهم فيه كلمة «إيراد»", () => {
    for (const label of Object.values(MONEY_LABELS)) expect(label).not.toContain("إيراد");
  });

  it("قيمة الأوردرات ليها شرح بيقول إنها مش فلوس مقبوضة", () => {
    expect(moneyNote("ordersValue")).toContain("مش فلوس مقبوضة");
    expect(moneyNote("net")).toContain("مرتجع");
  });

  it("كل خانة ليها اسم وشرح", () => {
    for (const figure of Object.keys(MONEY_LABELS) as MoneyFigure[]) {
      expect(moneyLabel(figure).length).toBeGreaterThan(2);
      expect(moneyNote(figure).length).toBeGreaterThan(2);
    }
  });
});

describe("الشاشات بتستعمل الأسماء دي", () => {
  const screens = ["app/dashboard/page.tsx", "app/reports/sales/page.tsx", "app/api/reports/sales/route.ts"];
  it("الداشبورد والتقرير والتصدير", () => {
    for (const file of screens) {
      const src = readFileSync(file, "utf8");
      // الاسم القديم اللي كان بيوعد بفلوس: ممنوع يرجع.
      expect(src, file).not.toContain("إجمالي المبيعات");
      expect(src, file).not.toContain('title="المبيعات"');
    }
  });
  it("التصدير فيه الأربع خانات كأعمدة", () => {
    const route = readFileSync("app/api/reports/sales/route.ts", "utf8");
    for (const label of ["قيمة الأوردر", "المحصّل", "المرتجع", "الصافي"]) expect(route).toContain(label);
  });
});
