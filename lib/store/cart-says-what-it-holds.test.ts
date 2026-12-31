// The cart lives in the browser, so the server sends a page that does not yet know what is in it.
//
// Three states a shopper can land on, and all three have to say something: while the read is landing
// («بنجهّز سلتك…»), when the bag is empty (a sentence and a way back to the products), and when the
// catalogue could not be read (not an empty bag). A blank page under the title was the defect.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import CartClient, { cartLinesVisible } from "../../components/store/cart-client";
import { DEFAULT_THEME } from "./themes";

const render = (loadFailed = false) =>
  renderToStaticMarkup(
    createElement(CartClient, { slug: "s", theme: DEFAULT_THEME, products: [], rates: { القاهرة: 65 }, loadFailed }),
  );

describe("السلة بتقول اللي فيها", () => {
  // The defect this guards: the empty state lived inside a card that hid itself whenever the step was not
  // one, so a shopper who emptied the bag mid-checkout got a title and a blank page. A test that only
  // reads the markup finds the words and passes — visibility is the thing to assert.
  it("السلة الفاضية بتفضل ظاهرة في أي خطوة", () => {
    expect(cartLinesVisible(1, 0)).toBe(true);
    expect(cartLinesVisible(2, 0)).toBe(true);
    expect(cartLinesVisible(3, 0)).toBe(true);
    expect(cartLinesVisible(1, 3)).toBe(true);
    expect(cartLinesVisible(2, 3)).toBe(false);
    expect(cartLinesVisible(3, 3)).toBe(false);
  });

  it("قبل ما تقرا السلة بتقول إنها بتجهّز، مش صفحة فاضية", () => {
    const html = render();
    expect(html).toContain("data-cart-loading");
    expect(html).toContain("بنجهّز سلتك…");
  });
});
