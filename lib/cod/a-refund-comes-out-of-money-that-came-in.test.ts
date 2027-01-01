// الحارس: الصافي مابيبقاش سالب من استرداد على فلوس مادخلتش.
import { describe, expect, it } from "vitest";
import { splitRefunds } from "./revenue";

const collected = new Map<string, number | null>([
  ["o1", 500],
  ["o2", 0],
  ["o3", null],
]);

describe("تقسيم الاسترداد", () => {
  it("استرداد على أوردر محصّل = مغطّى", () => {
    const split = splitRefunds([{ order_id: "o1", amount: 200 }], collected);
    expect(split.covered).toBe(200);
    expect(split.uncollected).toBe(0);
  });

  it("استرداد على أوردر محصّله صفر = غير مغطّى، مش خصم", () => {
    const split = splitRefunds([{ order_id: "o2", amount: 500 }], collected);
    expect(split.covered).toBe(0);
    expect(split.uncollected).toBe(500);
  });

  it("محصّل مجهول مايتخصمش (المجهول مش صفر)", () => {
    const split = splitRefunds([{ order_id: "o3", amount: 300 }], collected);
    expect(split.covered).toBe(0);
    expect(split.uncollected).toBe(300);
  });

  it("مبلغ ناقص بيتعد، مايتحسبش صفر", () => {
    const split = splitRefunds([{ order_id: "o1", amount: null }], collected);
    expect(split.unmeasured).toBe(1);
    expect(split.covered).toBe(0);
  });

  it("الصافي = محصّل − مغطّى، ومستحيل يبقى سالب من استرداد غير مغطّى", () => {
    const split = splitRefunds(
      [
        { order_id: "o1", amount: 200 },
        { order_id: "o2", amount: 1600 },
      ],
      collected,
    );
    expect(split.covered).toBe(200);
    expect(split.uncollected).toBe(1600);
    expect(500 - split.covered).toBe(300);
  });
});
