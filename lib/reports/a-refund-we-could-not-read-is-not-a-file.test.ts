// ثلاث حالات مجهولة في الفلوس، وكل واحدة كانت بتطلع رقم بثقة:
// ١) ملف CSV بيتحمّل ويتبعت لحد لما قراية المرتجعات تفشل → ٥٠٣ دلوقتي، مش ملف بأرقام ناقصة.
// ٢) شاشة المطابقة بتعرض المحصّل الكلي كأنه الصافي لما الصافي مجهول.
// ٣) عمولة التحصيل بتتحسب على الصافي بدل الإجمالي → الربح بيطلع أعلى من الحقيقة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { orderProfit } from "./profit";

const settings = { cod_fee_percent: 2.5, cod_fee_fixed: 0 } as never;

describe("المجهول في الفلوس", () => {
  it("ملف المبيعات مايتولّدش لو المرتجعات مش مقروءة", () => {
    const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");
    const csv = route.slice(route.indexOf('if (format === "csv") {'));
    expect(csv).toContain("refunds_unknown");
    expect(csv.indexOf("refunds_unknown")).toBeLessThan(csv.indexOf("csvStream"));
  });

  it("شاشة المطابقة: الصافي المجهول يفضل مجهول، مش المحصّل الكلي", () => {
    const route = readFileSync(join(process.cwd(), "app/api/reports/reconciliation/route.ts"), "utf8");
    expect(route).toContain("collectedNet: money.net");
    expect(route).not.toContain("money.net ?? split.collected.amount");
  });

  it("العمولة على الإجمالي: أوردر متحصّل ١٠٠٠ ومردود ٣٠٠ = ٢٥ مش ١٧.٥", () => {
    const line = orderProfit(
      { order_id: "o1", collected: 700, collectedGross: 1000, cost: 0, shipping: 0, refunded: 300 } as never,
      settings,
    );
    expect(line.codFee).toBe(25);
  });

  it("ومفيش مردود والإجمالي مش مسجّل: الصافي = الإجمالي، فالعمولة بتتحسب", () => {
    const line = orderProfit({ order_id: "o2", collected: 1000, cost: 0, shipping: 0 } as never, settings);
    expect(line.codFee).toBe(25);
  });

  it("وفيه مردود والإجمالي مش مسجّل: العمولة مش معروفة، مش أقل من الحقيقة", () => {
    const line = orderProfit({ order_id: "o3", collected: 700, cost: 0, shipping: 0, refunded: 300 } as never, settings);
    expect(line.codFee).toBeNull();
  });
});
