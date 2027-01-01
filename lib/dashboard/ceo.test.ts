import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_THRESHOLDS, buildCeoWidgets, isLost, light, lightSummary } from "./ceo";

const brain = {
  "products.products": [{ name: "ساعة", price: 1200, cost: 500, shipping: 60, return_cost: 40 }],
  "campaigns.campaigns": [
    { name: "ميتا", channel: "Meta", roas: 3.1, spend: 5000 },
    { name: "تيك توك", channel: "TikTok", roas: 1.2, spend: 3000 },
  ],
  "creative.winning_hooks": [{ text: "هوك رابح" }],
  "offers.offers": [{ name: "عرض الإطلاق" }],
};

const orders = [
  { status: "delivered", total: 1200, created_at: "2026-12-25T10:00:00Z", payment_status: "paid" },
  { status: "delivered", total: 1200, created_at: "2026-12-25T11:00:00Z", payment_status: "paid" },
  { status: "confirmed", total: 1200, created_at: "2026-12-25T12:00:00Z" },
  { status: "new", total: 1200, created_at: "2026-12-25T13:00:00Z" },
  { status: "canceled", total: 1200, created_at: "2026-12-25T14:00:00Z" },
];

const stages = [{ status: "done" }, { status: "flagged" }, { status: "pending" }, { status: "pending" }];

describe("the lights", () => {
  it("is unknown with no number, never green", () => {
    expect(light(null, DEFAULT_THRESHOLDS.roas)).toBe("unknown");
    expect(light(Number.NaN, DEFAULT_THRESHOLDS.roas)).toBe("unknown");
  });

  it("separates green, yellow and red on the two lines", () => {
    const lines = { green: 70, yellow: 50 };
    expect(light(75, lines)).toBe("green");
    expect(light(70, lines)).toBe("green");
    expect(light(55, lines)).toBe("yellow");
    expect(light(50, lines)).toBe("yellow");
    expect(light(20, lines)).toBe("red");
  });
});

describe("an empty project", () => {
  const widgets = buildCeoWidgets({ orders: [], variants: [], experiments: [], stages: [], brain: {} });

  it("still answers every widget the spec names", () => {
    expect(widgets.map((w) => w.key)).toEqual([
      "revenue", "avg_order", "profit", "campaign_health", "brand_health", "research_status", "active_experiments",
      "top_creative", "top_offer", "top_channel", "weakest_step", "cash_forecast",
    ]);
  });

  it("says the average order is not measured, instead of hiding the tile", () => {
    const avg = widgets.find((w) => w.key === "avg_order");
    expect(avg).toBeTruthy();
    expect(avg?.value).toBeNull();
    expect(avg?.note).toContain("مش مقاس");
    expect(avg?.state).toBe("unknown");
  });

  it("measures the average order from the orders when they carry a value", () => {
    const measured = buildCeoWidgets({
      orders: [
        { status: "new", total: 600, created_at: "2026-12-28T10:00:00Z" },
        { status: "new", total: 800, created_at: "2026-12-28T11:00:00Z" },
      ],
      variants: [],
      experiments: [],
      stages: [],
      brain: {},
    });
    const avg = measured.find((w) => w.key === "avg_order");
    expect(avg?.value).toBe(700);
    expect(avg?.state).toBe("green");
  });

  it("shows no number it cannot measure", () => {
    for (const widget of widgets) {
      if (widget.state === "unknown") expect(widget.value).toBeNull();
    }
    expect(widgets.find((w) => w.key === "profit")?.value).toBeNull();
    expect(widgets.find((w) => w.key === "revenue")?.value).toBeNull();
  });

  it("links every widget somewhere real", () => {
    for (const widget of widgets) {
      expect(widget.href.startsWith("/")).toBe(true);
      expect(widget.root_cause.length).toBeGreaterThan(10);
      expect(widget.note.length).toBeGreaterThan(3);
    }
  });
});

describe("a cost the brain does not state", () => {
  it("refuses the profit instead of reading a missing shipping cost as zero", () => {
    // cost and return_cost are stated; shipping is not. Zero would inflate the margin and the profit.
    const partial = { ...brain, "products.products": [{ name: "ساعة", price: 1200, cost: 500, return_cost: 40 }] };
    const widgets = buildCeoWidgets({ orders, variants: [], experiments: [], stages, brain: partial });
    const profit = widgets.find((w) => w.key === "profit")!;
    expect(profit.value).toBeNull();
    expect(profit.state).toBe("unknown");
    expect(profit.note).toContain("تكلفة الشحن");
  });

  it("still computes it when all three are there", () => {
    // The return share is weighted by the COD delivery rate: 2 delivered of the 2 parcels that left
    // is 100%, so no return cost is added. 500 + 60 = 560 a unit, (1200 - 560) × 2 delivered = 1280.
    const widgets = buildCeoWidgets({ orders, variants: [], experiments: [], stages, brain });
    expect(widgets.find((w) => w.key === "profit")!.value).toBe(1280);
  });

  it("prices the return share the way the COD report does, from the rows", () => {
    // One returned order among two delivered: return cost × (1 ÷ 2) = 20, so 500 + 60 + 20 = 580 a
    // unit. The old form used 1 − delivery rate (33%), which is a different fraction of a different
    // thing. Profit is on the two delivered orders: (1200 - 580) × 2 = 1240.
    const withReturn = orders.map((order) => (order.status === "canceled" ? { ...order, status: "returned" } : order));
    const widgets = buildCeoWidgets({ orders: withReturn, variants: [], experiments: [], stages, brain });
    const profit = widgets.find((w) => w.key === "profit")!;
    expect(profit.value).toBe(1240);
    expect(profit.note).toContain("الشحن المكرر مش مسجّل");
  });

  it("uses the COD report's delivery rate, not a second one of its own", () => {
    // Two delivered out of five orders is 40% by order count; two of the two parcels that left is
    // 100%. The board must say the second one, and say what it divides by.
    const widgets = buildCeoWidgets({ orders, variants: [], experiments: [], stages, brain });
    const forecast = widgets.find((w) => w.key === "cash_forecast")!;
    expect(forecast.note).toContain("نسبة وصول 100%");
    expect(forecast.note).toContain("اتشحن");
    expect(forecast.note).not.toContain("40%");
  });
});

describe("repeat courier attempts", () => {
  it("charges the second attempt to the delivered order, like /cod does", () => {
    // One delivered order took two attempts: one extra shipping of 60 over two delivered orders is 30
    // a unit, so the unit cost is 560 + 30 = 590 and the profit is (1200 - 590) × 2 = 1220.
    const retried = orders.map((order, index) => (order.status === "delivered" && index === 0 ? { ...order, ship_attempts: 2 } : order));
    const widgets = buildCeoWidgets({ orders: retried, variants: [], experiments: [], stages, brain });
    const profit = widgets.find((w) => w.key === "profit")!;
    expect(profit.value).toBe(1220);
    expect(profit.note).toContain("1 محاولة زيادة");
  });

  it("says the repeat shipping is not recorded when no order carries attempts", () => {
    const widgets = buildCeoWidgets({ orders, variants: [], experiments: [], stages, brain });
    expect(widgets.find((w) => w.key === "profit")!.note).toContain("مش مسجّل");
  });
});

describe("brand health", () => {
  it("divides by the catalogue, not by the rows that happen to exist", () => {
    // One saved field, ninety-three defined: 1 ÷ 93 = 1.1%, not 100% because the one row is filled.
    const oneField = { "brand.brand_name": "ساعة" };
    const widgets = buildCeoWidgets({ orders: [], variants: [], experiments: [], stages: [], brain: oneField, brainCatalogTotal: 93 });
    const health = widgets.find((w) => w.key === "brand_health")!;
    expect(health.value).toBe(1.1);
    expect(health.note).toContain("من 93");
  });

  it("says it is not measured when the catalogue count was not read", () => {
    const widgets = buildCeoWidgets({ orders: [], variants: [], experiments: [], stages: [], brain: { "brand.brand_name": "ساعة" } });
    const health = widgets.find((w) => w.key === "brand_health")!;
    expect(health.value).toBeNull();
    expect(health.state).toBe("unknown");
    expect(health.note).toContain("مش مقاسة");
  });
});

describe("the average order", () => {
  it("divides by the orders that carry a value and says so", () => {
    // One live order has no total: the sum is 3600 over the 3 orders that carry a value, so the
    // average is 1200 — not 3600 ÷ 4, which would read the missing total as a zero. The tile says
    // how many orders the average rests on.
    const partial = orders.map((order) => (order.status === "confirmed" ? { ...order, total: null } : order));
    const widgets = buildCeoWidgets({ orders: partial, variants: [], experiments: [], stages, brain });
    const tile = widgets.find((w) => w.key === "avg_order")!;
    expect(tile.label).toBe("متوسط الأوردر المسجّل");
    expect(tile.note).toContain("من 4 أوردر حي");
    expect(tile.value).toBe(1200);
  });
});

describe("revenue, named for what it counts", () => {
  it("calls the placed value what it is, and points at the collected number elsewhere", () => {
    const widgets = buildCeoWidgets({ orders, variants: [], experiments: [], stages, brain });
    const revenue = widgets.find((w) => w.key === "revenue")!;
    expect(revenue.label).toBe("إيراد اللي اتعمل");
    expect(revenue.note).toContain("مش فلوس دخلت");
    expect(revenue.root_cause).toContain("إيراد اللي دخل");
  });
});

describe("an order with no recorded total", () => {
  it("does not call the brain's price an average order", () => {
    // The orders exist but none carries a total, and the brain states a price. The price is not a
    // measurement of these orders, so the average, the margin, the profit and the forecast are unknown.
    const priceless = orders.map((order) => ({ ...order, total: null }));
    const widgets = buildCeoWidgets({ orders: priceless, variants: [], experiments: [], stages, brain });
    const get = (key: string) => widgets.find((w) => w.key === key)!;
    expect(get("revenue").value).toBeNull();
    expect(get("profit").value).toBeNull();
    expect(get("profit").state).toBe("unknown");
    expect(get("cash_forecast").value).toBeNull();
    expect(get("profit").note).not.toContain("متوسط أوردر");
  });
});

describe("a project with numbers", () => {
  const widgets = buildCeoWidgets({ orders, variants: [], experiments: [{ status: "running" }], stages, brain });
  const get = (key: string) => widgets.find((w) => w.key === key)!;

  it("counts revenue without the cancelled order", () => {
    expect(get("revenue").value).toBe(4800);
    expect(get("revenue").note).toContain("4 أوردر");
  });

  it("computes profit from price, cost, shipping and the return share", () => {
    // Profit is measured on the delivered orders: 2 × 1200 = 2400, unit cost 500 + 60 = 560 with no
    // returns, so (1200 - 560) × 2 = 1280. Same basis as /cod, which is the point.
    expect(get("profit").value).toBe(1280);
    expect(get("profit").state).toBe("green");
  });

  it("reads campaign health from the campaigns the brain holds", () => {
    expect(get("campaign_health").value).toBe(2.15);
    expect(get("campaign_health").state).toBe("yellow");
  });

  it("names the strongest channel by ROAS, not by order", () => {
    expect(get("top_channel").note).toContain("Meta");
  });

  it("finds the weakest funnel step", () => {
    // 5 orders created, 3 confirmed (60%), 2 of those delivered (66.7%): the weakest step is the
    // first one. The test used to assert the second pair's label next to the first pair's number.
    expect(get("weakest_step").note).toContain("أوردرات اتعملت ← أوردرات اتأكدت");
    expect(get("weakest_step").value).toBe(60);
  });

  it("labels the cash forecast as an estimate and says what it multiplies", () => {
    const cash = get("cash_forecast");
    expect(cash.estimated).toBe(true);
    expect(cash.note).toContain("نسبة وصول");
    // Only the one confirmed order can still arrive: no parcel is out, and the new, cancelled and
    // returned orders are not money on its way. 1 × 1200 × 100% = 1200. (It was 3600 while the
    // forecast counted every order that had not been delivered yet.)
    expect(cash.value).toBe(1200);
    expect(cash.note).toContain("ممكن يوصل");
  });

  it("counts the lights", () => {
    const summary = lightSummary(widgets);
    expect(summary.green + summary.yellow + summary.red + summary.unknown).toBe(widgets.length);
    // The fixture's brain carries no catalogue, so brand health is honestly «مش مقاسة»: one unknown
    // is the right count here, and the widget says why instead of printing 100%.
    expect(summary.unknown).toBe(widgets.filter((widget) => widget.state === "unknown").length);
    expect(widgets.find((widget) => widget.key === "brand_health")?.state).toBe("unknown");
  });
});

describe("statuses", () => {
  it("treats a cancelled or returned order as lost money, in Arabic and English", () => {
    for (const status of ["canceled", "cancelled", "مرتجع", "returned", "مرفوض"]) expect(isLost(status)).toBe(true);
    for (const status of ["new", "confirmed", "delivered"]) expect(isLost(status)).toBe(false);
  });
});

describe("the funnel counts the desk's states, not a list of spellings", () => {
  const weakest = (rows: Array<{ status: string; total: number | null; created_at: string }>) =>
    buildCeoWidgets({ orders: rows, variants: [], experiments: [], stages: [], brain: {} }).find((w) => w.key === "weakest_step");

  const at = (status: string) => [
    { status, total: 1200, created_at: "2026-12-25T10:00:00Z" },
    { status: "new", total: 1200, created_at: "2026-12-25T11:00:00Z" },
  ];

  it("counts a delivery written in another spelling exactly like «delivered»", () => {
    // «تم التوصيل» is delivered in `lib/cod/lifecycle.ts`. The board kept its own three spellings, so
    // this parcel was delivered on /cod and invisible here.
    expect(weakest(at("تم التوصيل"))).toEqual(weakest(at("delivered")));
    expect(weakest(at("مسلّم"))).toEqual(weakest(at("delivered")));
  });

  it("counts an order in preparation as past confirmation, like the COD report does", () => {
    expect(weakest(at("قيد التجهيز للشحن"))).toEqual(weakest(at("preparing")));
  });

  it("keeps its own list of status spellings out of the file", () => {
    const text = readFileSync(join(process.cwd(), "lib/dashboard/ceo.ts"), "utf8");
    expect(text).toMatch(/normalizeStatus/);
    expect(text).toMatch(/pastConfirmationCount/);
    expect(text).not.toMatch(/"تم التسليم"/);
    expect(text).not.toMatch(/"تم الشحن"/);
  });
});

describe("the board's money is the net of refunds", () => {
  const money = (refunds: Array<{ amount: number | null }>) => {
    const widgets = buildCeoWidgets({
      orders: [
        { status: "delivered", total: 1000, created_at: "2026-12-25T10:00:00Z", payment_status: "paid" },
        { status: "delivered", total: 1000, created_at: "2026-12-25T11:00:00Z", payment_status: "paid" },
      ],
      variants: [],
      experiments: [],
      stages: [],
      brain: { "products.products": [{ name: "ساعة", price: 1000, cost: 400, shipping: 60, return_cost: 40 }] },
      refunds,
    });
    return widgets.find((w) => w.key === "profit");
  };

  it("measures the profit after what was paid back", () => {
    const before = money([]);
    const after = money([{ amount: 600 }]);
    expect(before?.value).not.toBeNull();
    expect(after?.value).toBeLessThan(before?.value ?? 0);
    expect(after?.note).toContain("بعد مردود 600");
  });

  it("names a refund row with no amount instead of reading it as zero", () => {
    expect(money([{ amount: null }])?.note).toContain("1 مرتجع من غير مبلغ");
  });
});
