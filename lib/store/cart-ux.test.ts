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
    expect(source).toMatch(/priced\.length > 0 && step === 1 && !recovered \?/);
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

// The two ways a phone loses the order it just made.
//
// 1. The back button. On a phone it is the way out of a page, and the checkout ignored it: from
//    «بياناتك» it went to the product page, past the cart the shopper wanted to change. Each step is an
//    entry in the history now, and a back press walks the checkout backwards.
// 2. The connection. The order was written and the answer never arrived, so the shopper came back to a
//    cart she could not read: did she buy or not? The order row is asked, and a found order is said out
//    loud with its number — and the same bag is not sold to her twice.
const route = readFileSync(join(process.cwd(), "app/api/store/cart-order/route.ts"), "utf8");

describe("the back button walks the checkout, it does not leave it", () => {
  it("puts each step in the browser's history", () => {
    expect(source).toContain("window.history.pushState");
    expect(source).toContain("window.history.go(-distance)");
    expect(source).toContain("stepRef");
    // Every forward move goes through one function, so a new button cannot forget the history entry.
    expect(source).toContain("const goTo = (next: number)");
    expect(source).toMatch(/onClick=\{\(\) => goTo\(2\)\}/);
  });

  it("reads the history entry it pushed, and holds the shopper inside the checkout", () => {
    expect(source).toContain('addEventListener("popstate"');
    expect(source).toContain("cartStep");
    expect(source).toContain("data-cart-leave-note");
  });

  it("asks before the tab closes on a filled form", () => {
    expect(source).toContain('addEventListener("beforeunload"');
    expect(source).toMatch(/if \(step < 2\) return;/);
  });
});

describe("an order that was written but never confirmed", () => {
  it("says the order number when the shopper comes back to the cart", () => {
    expect(source).toContain("data-cart-recovered");
    expect(source).toContain("وصلنا أوردرك");
    expect(source).toContain("كلّمنا");
    expect(source).toContain("data-cart-recovered-link");
  });

  it("does not let the same bag be ordered again", () => {
    // The forward button, the details step, the fixed bar and the confirmation are all closed while a
    // recovered order is on screen; the only ways on are the order itself and a clean bag.
    expect(source).toMatch(/priced\.length > 0 && !recovered \?/);
    // The confirm box now also needs the lines themselves, not just a quote: it could open on a step with
    // an empty basket list while the rows were still loading. `confirmReady` is that condition, in one place.
    expect(source).toContain("confirmReady(confirmLines.length, Boolean(quote))");
    expect(source).toMatch(/quote && confirmReady\(confirmLines\.length, true\) && !recovered \?/);
    expect(source).toContain("data-cart-recovered-new");
  });

  it("asks the order row, not the phone's memory", () => {
    expect(source).toContain("recover: true");
    expect(source).toContain("const pendingKey = `${key}:pending`");
    expect(source).toContain("lookForOrder");
  });

  it("the route can be asked whether an order already exists for this bag", () => {
    expect(route).toContain("RECENT_ORDER_MS");
    expect(route).toContain('.eq("bundle", cartSummary(pricing.lines))');
    expect(route).toContain('.eq("total", total)');
    expect(route).toContain("found: Boolean(found)");
  });

  it("the lookup only reads — the write and the duplicate look stay in one place", () => {
    // `order_place` owns «this is the same order» and the write in one transaction. A second place
    // deciding it would drift, and the one that drifts ships a second parcel.
    const recoverAt = route.indexOf("if (body.recover === true) {");
    const placeAt = route.indexOf("callOrderPlace(");
    expect(recoverAt).toBeGreaterThan(-1);
    expect(placeAt).toBeGreaterThan(recoverAt);
    const block = route.slice(recoverAt, placeAt);
    expect(block).not.toContain(".insert(");
    // «هل ده نفس الأوردر؟» قراره في `order_place` وحدها. الاستثناء الوحيد المسموح: السؤال عن **مفتاح
    // التكرار** (`order_by_idempotency`) — ده سؤال تاني: «الطلب ده اتبعت قبل كده؟» مش «الأوردر ده موجود؟»،
    // والإجابة عليه قبل الكتابة هي اللي بتمنع أوردر تاني بنفس المفتاح لو نافذة التكرار في الدالة عدّت.
    const rpcCalls = [...block.matchAll(/\.rpc\(\s*"([^"]+)"/g)].map((match) => match[1]);
    expect(rpcCalls.filter((name) => name !== "order_by_idempotency"), "قرار تاني للتكرار جنب order_place").toEqual([]);
  });

  it("the route writes nothing itself: the order and its lines go through order_place", () => {
    // The shape of the route changed under this test once already (`insert` → `order_place`), and a test
    // that reads line numbers stops being a guard the moment it does. These are the facts that matter:
    // no direct insert into either order table, and one call that owns the count, the duplicate look and
    // the write.
    expect(route).not.toMatch(/\.from\("landing_orders"\)\s*\.insert/);
    expect(route).not.toMatch(/\.from\("landing_order_items"\)\s*\.insert/);
    // النداء الواحد (`callOrderPlace`) هو اللي بيمسك العدّ والتكرار والكتابة، وبيدخل بفرع الزائر
    // (`p_visitor => true`) — لأن `0321` منعت `anon` والكتابة بقت service_role.
    expect(route).toContain("callOrderPlace({ row, lines: orderLines, ip })");
    expect(route).not.toContain('.rpc("order_place"');
  });

  it("a repeat is the database's answer, passed through — not a second search in the route", () => {
    // `order_place` counts and writes in one transaction and answers `duplicate: true` with the order
    // that exists. The route may not decide that on its own: two places deciding it drift apart, and the
    // one that drifts ships a second parcel.
    expect(route).toContain("const duplicate = answer?.duplicate === true;");
    expect(route).toContain("duplicate,");
    // The side effects a repeat must not run twice are gated on it.
    expect(route).toMatch(/if \(coupon && id && !duplicate\)/);
  });

  it("the answer says whether the press was a repeat", () => {
    expect(route).toContain("duplicate");
    expect(route).toMatch(/if \(coupon && id && !duplicate\)/);
  });
});

describe("the line says one price when there is only one price", () => {
  it("does not print the unit price beside the same number as the line total", () => {
    // At a quantity of one, «450 ج.م» under the name and «450 ج.م» on the row were the same figure twice,
    // which reads as two charges. The unit price is shown only when it differs from the line total.
    expect(source).toMatch(/line\.qty > 1 \? \(/);
    expect(source).toContain("السعر على الصفحة");
  });
});
