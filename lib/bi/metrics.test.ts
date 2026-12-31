// The metric catalogue: every number has a formula, and every gap has a reason.
import { describe, expect, it } from "vitest";
import { METRIC_DEFINITIONS, buildMetrics, byArea, unmeasured, type BiInput } from "./metrics";

const input = (over: Partial<BiInput> = {}): BiInput => ({
  orders: [
    { phone: "01000000001", status: "delivered", total: 700, created_at: "2026-12-20T10:00:00Z" },
    { phone: "01000000001", status: "delivered", total: 700, created_at: "2026-12-21T10:00:00Z" },
    { phone: "01000000002", status: "delivered", total: 700, created_at: "2026-12-21T11:00:00Z" },
    { phone: "01000000003", status: "new", total: 600, created_at: "2026-12-22T10:00:00Z" },
  ],
  spend: 1000,
  // The real screen: the campaigns' spend column has no date, so its sum covers no period.
  spendPeriod: "undated",
  deliveredRevenue: 2100,
  deliveredCount: 3,
  placed: 4,
  confirmation: 75,
  delivery: 100,
  returns: 0,
  costPerDelivered: 260,
  marginPerDelivered: 440,
  breakEvenCpa: 440,
  ...over,
});

describe("the catalogue and the builder agree", () => {
  it("returns one metric per definition, in the catalogue's order", () => {
    const metrics = buildMetrics(input());
    expect(metrics.map((m) => m.key)).toEqual(METRIC_DEFINITIONS.map((d) => d.key));
  });

  it("gives every metric a formula, at least one named input, and a direction", () => {
    for (const definition of METRIC_DEFINITIONS) {
      expect(definition.formula.trim(), definition.key).not.toBe("");
      expect(definition.inputs.length, definition.key).toBeGreaterThan(0);
      expect(["higher", "lower"], definition.key).toContain(definition.direction);
    }
  });

  it("groups every metric under exactly one area", () => {
    const grouped = byArea(buildMetrics(input()));
    expect(grouped.flatMap((g) => g.metrics)).toHaveLength(METRIC_DEFINITIONS.length);
    for (const group of grouped) expect(group.metrics.every((m) => m.area === group.area)).toBe(true);
  });
});

describe("the numbers the rows support", () => {
  it("prices an order and a delivered customer from spend that covers the same period", () => {
    const metrics = buildMetrics(input({ spendPeriod: "window" }));
    const value = (key: string) => metrics.find((m) => m.key === key)?.value;
    expect(value("spend")).toBe(1000);
    expect(value("cost_per_placed_order")).toBe(250);
    expect(value("cac_per_delivered")).toBe(333.33);
    expect(value("mer")).toBe(2.1);
    expect(value("aov_placed")).toBe(675);
    expect(value("aov_delivered")).toBe(700);
    expect(value("revenue_collected")).toBe(2100);
  });

  it("counts a customer by their phone, so a second order is a repeat and not a second customer", () => {
    const metrics = buildMetrics(input());
    const repeat = metrics.find((m) => m.key === "repeat_order_rate");
    expect(repeat?.value).toBe(33.3);
    expect(repeat?.note).toContain("1 من 3");
    expect(metrics.find((m) => m.key === "revenue_per_customer")?.value).toBe(700);
  });

  it("passes the COD numbers through instead of recomputing them", () => {
    const metrics = buildMetrics(input());
    expect(metrics.find((m) => m.key === "cost_per_delivered")?.value).toBe(260);
    expect(metrics.find((m) => m.key === "break_even_cpa")?.value).toBe(440);
  });
});

describe("the numbers the rows cannot support", () => {
  it("names the missing platform data instead of printing zero", () => {
    const metrics = buildMetrics(input());
    for (const key of ["impressions", "ctr"]) {
      const metric = metrics.find((m) => m.key === key);
      expect(metric?.value).toBeNull();
      expect(metric?.note).toContain("مفيش جدول");
    }
  });

  it("refuses lifetime value and says what the number on the screen actually is", () => {
    const ltv = buildMetrics(input()).find((m) => m.key === "ltv");
    expect(ltv?.value).toBeNull();
    expect(ltv?.note).toContain("مش قيمة العمر");
  });

  it("refuses to divide the 90-day orders by spend that has no period", () => {
    // The defect: «الصرف مش محدود بفترة». A CPA built from this year's spend and last quarter's
    // orders reads as a fact and is not one, so the three numbers that would do it are unmeasured and
    // name the missing side.
    const metrics = buildMetrics(input({ spendPeriod: "undated" }));
    const metric = (key: string) => metrics.find((m) => m.key === key);
    expect(metric("spend")?.value).toBe(1000);
    expect(metric("spend")?.note).toContain("من غير تاريخ");
    for (const key of ["cost_per_placed_order", "cac_per_delivered", "mer"]) {
      expect(metric(key)?.value, key).toBeNull();
      expect(metric(key)?.note, key).toContain("من غير تاريخ");
    }
  });

  it("says which parcels were charged their own product and which took the catalogue average", () => {
    const metrics = buildMetrics(input({ costPerDelivered: 360, costBasis: { ownProduct: 1, catalogueAverage: 1 } }));
    const note = metrics.find((m) => m.key === "cost_per_delivered")?.note ?? "";
    expect(note).toContain("1 أوردر بتكلفة منتجه و1 بمتوسط الكتالوج");
  });

  it("says why the spend-based numbers are missing when the brain has no campaigns", () => {
    const metrics = buildMetrics(input({ spend: null }));
    expect(metrics.find((m) => m.key === "cost_per_placed_order")?.value).toBeNull();
    expect(metrics.find((m) => m.key === "cost_per_placed_order")?.note).toContain("صرف الحملات");
    expect(metrics.find((m) => m.key === "mer")?.value).toBeNull();
  });

  it("survives an empty period without inventing a single number", () => {
    const metrics = buildMetrics(input({ orders: [], placed: 0, deliveredCount: 0, deliveredRevenue: null, confirmation: null, delivery: null, returns: null }));
    expect(metrics.find((m) => m.key === "placed")?.value).toBe(0);
    expect(metrics.find((m) => m.key === "repeat_order_rate")?.value).toBeNull();
    expect(unmeasured(metrics).length).toBeGreaterThanOrEqual(10);
  });

  it("divides both averages by the orders that carry a value, and says how many that was", () => {
    const metrics = buildMetrics(
      input({
        orders: [
          { phone: "01000000001", status: "delivered", total: 700, created_at: "2026-12-20T10:00:00Z" },
          { phone: "01000000002", status: "delivered", total: 900, created_at: "2026-12-21T10:00:00Z" },
          { phone: "01000000003", status: "delivered", total: null, created_at: "2026-12-21T11:00:00Z" },
          { phone: "01000000004", status: "new", total: null, created_at: "2026-12-22T10:00:00Z" },
        ],
        placed: 4,
        deliveredCount: 3,
        deliveredRevenue: 1600,
      }),
    );
    const metric = (key: string) => metrics.find((m) => m.key === key);
    expect(metric("aov_delivered")?.value).toBe(800);
    expect(metric("aov_delivered")?.note).toContain("2 أوردر متسلّم بقيمة من 3");
    expect(metric("aov_placed")?.value).toBe(800);
    expect(metric("aov_placed")?.note).toContain("2 أوردر بقيمة من 4");
  });

  it("counts the orders it had to drop for having no phone number", () => {
    const metrics = buildMetrics(
      input({
        orders: [
          { phone: "01000000001", status: "delivered", total: 700, created_at: "2026-12-20T10:00:00Z" },
          { phone: null, status: "delivered", total: 700, created_at: "2026-12-21T10:00:00Z" },
        ],
      }),
    );
    const note = metrics.find((m) => m.key === "repeat_order_rate")?.note ?? "";
    expect(note).toContain("1 أوردر من غير رقم اتشال");
  });
});
