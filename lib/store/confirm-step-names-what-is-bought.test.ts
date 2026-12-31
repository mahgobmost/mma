// The confirm step is the last screen before money changes hands, and it used to say «المنتجات 2,890 ج.م»
// and nothing else: no product name, no quantity. A cash-on-delivery buyer pressed «أكّد الأوردر» without
// seeing what they were buying, and a wrong line only turned up at the door.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConfirmLines } from "../../components/store/cart-client";
import { DEFAULT_THEME } from "./themes";

const render = (items: Array<{ name: string; qty: number; unit: number }>) =>
  renderToStaticMarkup(createElement(ConfirmLines, { items, currency: "EGP", theme: DEFAULT_THEME }));

describe("خطوة التأكيد", () => {
  it("بتسمّي اللي الشاري بيشتريه وكميته وسعره", () => {
    const html = render([
      { name: "سماعات لاسلكية — VOLT Air One", qty: 2, unit: 1445 },
      { name: "شاحن سريع", qty: 1, unit: 349 },
    ]);
    expect(html).toContain("سماعات لاسلكية — VOLT Air One");
    expect(html).toContain("شاحن سريع");
    expect(html).toContain("× 2");
    expect(html).toContain("× 1");
    // السعر على السطر = سعر الوحدة × الكمية، مش الإجمالي المجمّع.
    expect(html).toContain("2,890");
    expect(html).toContain("349");
    expect(html).toContain("data-cart-confirm-lines");
  });

  it("ومابترسمش صندوق فاضي لو مفيش بنود", () => {
    expect(render([])).toBe("");
  });
});
