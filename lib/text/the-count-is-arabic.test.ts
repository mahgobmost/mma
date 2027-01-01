// «هيتأرشف 9 أوردر» — النص بيتكتب مرة واحدة وبيتقري لكل تاجر، والعدّ بالعربي مش رقم + كلمة.
import { describe, expect, it } from "vitest";
import { ordersCount } from "./arabic-count";

describe("العدّ بالعربي", () => {
  it("واحد واتنين ومفرد الجمع", () => {
    expect(ordersCount(1)).toBe("أوردر واحد");
    expect(ordersCount(2)).toBe("أوردرين");
    expect(ordersCount(3)).toBe("3 أوردرات");
    expect(ordersCount(9)).toBe("9 أوردرات");
    expect(ordersCount(10)).toBe("10 أوردرات");
  });

  it("وفوق العشرة مفرد", () => {
    expect(ordersCount(11)).toBe("11 أوردر");
    expect(ordersCount(150)).toBe("150 أوردر");
  });

  it("والصفر بيتعامل معاه زي الجمع", () => {
    expect(ordersCount(0)).toBe("0 أوردر");
  });
});
