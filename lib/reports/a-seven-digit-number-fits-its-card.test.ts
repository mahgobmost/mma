// رقم المتجر لازم يشيل نفسه في كارت التقارير.
//
// اتقاس على الحي: «18,129,711 ج.م» عرضه 173px جوه خانة 120px — الرقم بيطلع برّه الكارت وبيخشّ في اللي
// جنبه، على الشاشة العادية مش في الطباعة. الرقم والوحدة مربوطين بمسافة غير فاصلة، فمفيش لفّ ينقذها.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { METRIC_CARD_MIN_WIDTH, METRIC_CARD_PADDING_PX, metricCardFits, metricTextWidth } from "@/lib/reports/metric-card";

const page = readFileSync(join(process.cwd(), "app/reports/sales/page.tsx"), "utf8");

describe("الكارت بيشيل الرقم", () => {
  it("٩ خانات + الوحدة بيدخلوا", () => {
    expect(metricCardFits()).toBe(true);
  });

  it("والقياس مش تخمين: نفس الرقم اللي اتقاس على الشاشة", () => {
    // 173px عند 24px — والخط عندنا 20px، فالرقم المفروض يصغر بنسبة 20/24.
    expect(metricTextWidth("18,129,711 ج.م")).toBeLessThanOrEqual(173);
    expect(metricTextWidth("18,129,711 ج.م")).toBeLessThanOrEqual(METRIC_CARD_MIN_WIDTH - METRIC_CARD_PADDING_PX);
  });

  it("والخانة اللي اتقالت في القياس (120px) مابقتش كفاية — وده اللي بنحرسه", () => {
    expect(metricTextWidth("18,129,711 ج.م")).toBeGreaterThan(120);
  });

  it("الصفحة بتستعمل العرض المشترك، والخط مش أكبر من المقاس", () => {
    expect(page).toContain("METRIC_CARD_MIN_WIDTH");
    expect(page).not.toContain('fontSize: "var(--text-xl)", fontWeight: 700, fontVariantNumeric: "tabular-nums" }>{money(');
  });
});
