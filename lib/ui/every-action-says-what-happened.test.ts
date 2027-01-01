import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { changeReport, changedFrom } from "./change-report";

describe("جملة نتيجة الإجراء", () => {
  it("صفر تغيير بيتقال، مش سكوت", () => {
    const sentence = changeReport({ changed: false, what: "حالة الأوردر" });
    expect(sentence).toContain("ماحصلش أي تغيير");
    expect(sentence).toContain("حالة الأوردر");
  });

  it("تغيير حصل بيتقال", () => {
    expect(changeReport({ changed: true, what: "المبلغ المحصّل" })).toContain("اتغيّر");
  });

  it("مجهول بيتقال مجهول، مش «تم»", () => {
    const sentence = changeReport({ changed: null, what: "دور العضو" });
    expect(sentence).toContain("مش عارفين");
    expect(sentence).not.toContain("اتغيّر:");
  });

  it("مفيش حالة بترجع فاضي", () => {
    for (const changed of [true, false, null]) expect(changeReport({ changed, what: "الحالة" }).length).toBeGreaterThan(5);
  });

  it("قراية العدد من الرد: 0 مش مجهول", () => {
    expect(changedFrom({ changed: 0 })).toBe(false);
    expect(changedFrom({ changed: 2 })).toBe(true);
    expect(changedFrom({ changed: true })).toBe(true);
    expect(changedFrom({ ok: true })).toBeNull();
    expect(changedFrom(null)).toBeNull();
  });
});

describe("الشاشات بتستعمل الجملة", () => {
  const screens = ["app/orders/[id]/page.tsx", "app/orders/page.tsx"];
  it("كل شاشة بتكتب نتيجة الإجراء بالدالة", () => {
    for (const file of screens) {
      const src = readFileSync(file, "utf8");
      expect(src, file).toContain("changeReport(");
    }
  });
});
