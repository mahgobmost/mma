import { describe, expect, it } from "vitest";
import { filterSchedules, statusCounts } from "./schedule-filter";

const LABEL: Record<string, string> = { weekly_optimization: "تحسين أسبوعي", trend_scan: "مسح الترندات" };
const label = (kind: string) => LABEL[kind] ?? kind;
const rows = [
  { kind: "weekly_optimization", enabled: true },
  { kind: "trend_scan", enabled: false },
  { kind: "trend_scan", enabled: true },
];

describe("فلتر المجدول", () => {
  it("العدادات", () => {
    expect(statusCounts(rows)).toEqual({ all: 3, on: 2, off: 1 });
  });

  it("تاب «موقوف» بيرجّع الموقوف بس", () => {
    expect(filterSchedules(rows, "off", "", label)).toHaveLength(1);
  });

  it("البحث بالعربي بيلاقي الشغلانة", () => {
    expect(filterSchedules(rows, "all", "تحسين", label)).toHaveLength(1);
  });

  it("البحث بمفتاح الداتابيز كمان بيلاقي", () => {
    expect(filterSchedules(rows, "all", "trend", label)).toHaveLength(2);
  });

  it("تاب + بحث مع بعض", () => {
    expect(filterSchedules(rows, "on", "ترندات", label)).toHaveLength(1);
  });

  it("مسافة زيادة في البحث مش بتكسر", () => {
    expect(filterSchedules(rows, "all", "  تحسين  ", label)).toHaveLength(1);
  });
});
