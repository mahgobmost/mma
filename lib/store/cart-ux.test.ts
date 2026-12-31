// The cart's two ways of losing an order.
//
// 1. The step rail looked like four buttons and answered none of them: the live check pressed it four
//    times and nothing moved, because a step only became clickable after it was behind you — and even
//    then it was styled exactly like the ones that did nothing. Something you cannot press must not be
//    shaped like a button.
// 2. On a 390px screen the «كمّلي» button sat under the product shelf, below the fold, with no sign it
//    existed. The fixed bar is the way forward, and it has to leave the iPhone's home indicator room.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "components/store/cart-client.tsx"), "utf8");

describe("the cart's rail is a stepper, not four dead buttons", () => {
  it("renders a real button only for the steps behind her", () => {
    // `done ? <button … data-cart-step-back> : <span … data-cart-step>`
    expect(source).toContain("data-cart-step-back");
    expect(source).toContain("data-cart-step");
    const buttonAt = source.indexOf("data-cart-step-back");
    const spanAt = source.indexOf("data-cart-step>");
    expect(buttonAt).toBeGreaterThan(-1);
    expect(spanAt).toBeGreaterThan(-1);
    // The two are in the two branches of one ternary, and the branch is `done`.
    expect(source).toMatch(/return done \? \(/);
  });

  it("does not put a pointer cursor on a step that does nothing", () => {
    const rail = source.slice(source.indexOf("const steps ="), source.indexOf("return (\n    <div style={{ display: \"grid\", gap: 14 }}>"));
    expect(rail).toContain('cursor: "default"');
    expect(rail).toContain('cursor: "pointer"');
  });
});

describe("the way forward is on the first screen", () => {
  it("carries a fixed bar with the total and the next step, on the cart step only", () => {
    expect(source).toContain("data-cart-bar");
    expect(source).toContain("data-cart-bar-next");
    expect(source).toContain("data-cart-bar-total");
    // The bar is shown while she is on the cart: a fixed bar on the payment step would cover the form.
    expect(source).toMatch(/priced\.length > 0 && step === 1 \?/);
  });

  it("leaves room for the home indicator", () => {
    expect(source).toContain("env(safe-area-inset-bottom");
  });

  it("shows one count in the header and in the bar", () => {
    // Two hand-rolled plural ternaries drifted apart in the mock sent as proof: «2 قطعة» in the heading,
    // «3 قطعة» in the bar. One label, two places that read it.
    expect(source).toContain("const countLabel = arabicCount(count, PRODUCT_FORMS)");
    expect(source).toContain("data-cart-count>{countLabel}");
    expect(source).toContain("data-cart-bar-count>{countLabel}");
    expect(source).not.toMatch(/count === 1 \? "قطعة"/);
  });

  it("shows the same total as the button inside the page", () => {
    // One `goodsTotal`, used by both: two expressions would eventually be two numbers.
    const uses = source.match(/goodsTotal/g) ?? [];
    expect(uses.length).toBeGreaterThanOrEqual(3); // the declaration, the bar, the button
    expect(source).not.toMatch(/كمّلي — \{money\(joined\.reduce/);
  });
});
