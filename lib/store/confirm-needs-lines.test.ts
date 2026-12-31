// The last step before money changes hands must never open on a total alone.
//
// The confirm card used to be gated on the quote existing, so a render between the quote landing and the
// lines being read could show «2,955 ج.م» and an «أكّد الأوردر» button with no product named anywhere on
// the screen. The lines are part of the condition now, and the button is disabled without them.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { confirmReady, ConfirmLines } from "../../components/store/cart-client";
import { DEFAULT_THEME } from "./themes";

describe("خطوة التأكيد", () => {
  it("مابتتفتحش من غير بنود، ولا من غير إجمالي", () => {
    expect(confirmReady(0, true)).toBe(false);
    expect(confirmReady(0, false)).toBe(false);
    expect(confirmReady(2, false)).toBe(false);
    expect(confirmReady(2, true)).toBe(true);
  });

  it("والبنود بتتسمّى لما تبقى موجودة", () => {
    const html = renderToStaticMarkup(
      createElement(ConfirmLines, { items: [{ name: "سماعات", qty: 2, unit: 100 }], currency: "EGP", theme: DEFAULT_THEME }),
    );
    expect(html).toContain("سماعات");
    expect(html).toContain("× 2");
    expect(html).toContain("200");
  });
});
