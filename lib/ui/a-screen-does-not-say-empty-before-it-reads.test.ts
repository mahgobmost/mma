// «مفيش» قبل ما الرد يوصل = كدب ولو لثانية.
//
// العطل المقيس: الداشبورد بيعرض «مفيش أوردرات في الفترة دي» في أول render، والداتا لسه في السكة — على
// متجر فيه أوردرات. نفس القاعدة على أي شاشة عندها حالة فاضية: لحد ما الرد يرجع، الحالة «بيقرا…».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dashboard = readFileSync(join(process.cwd(), "app/dashboard/page.tsx"), "utf8");

describe("الحالة الفاضية بعد القراية بس", () => {
  it("الداشبورد بيفرّق بين «لسه بنقرا» و«مفيش»", () => {
    expect(dashboard).toContain("orders === null");
    expect(dashboard).toContain("بيقرا…");
  });

  it("ومفيش سطر «مفيش أوردرات» غير محكوم بحالة القراية", () => {
    const lines = dashboard.split("\n").filter((line) => line.includes("مفيش أوردرات في الفترة دي"));
    expect(lines.length).toBeGreaterThan(0);
    // كل ظهور لازم يكون جوه فرع `!orders.length` أو `orders === null` — مش على طول.
    for (const line of lines) {
      const near = dashboard.slice(Math.max(0, dashboard.indexOf(line) - 400), dashboard.indexOf(line));
      expect(near).toMatch(/orders === null|!orders\.length/);
    }
  });
});
