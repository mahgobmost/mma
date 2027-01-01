// Seven fields on the step where the shopper has already decided to buy.
//
// The checkout asked for a name, a phone, the same phone again, an address, an email, a governorate and a
// discount code — and its primary button was disabled until every one of them was filled, with no sentence
// saying which was missing. The shop sells cash on delivery to one country: four fields are enough, the
// code belongs under them, and a press on the button names what is missing instead of doing nothing.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const cart = readFileSync(join(process.cwd(), "components/store/cart-client.tsx"), "utf8");
// The two markers are attributes, not prefixes: the confirm step now also carries `data-cart-confirm-lines`
// (the basket lines above the totals), and a plain `indexOf("data-cart-confirm")` found that one first — the
// slice came out empty and this file failed on a tree where the form was fine.
const form = cart.slice(cart.search(/data-cart-details[\s>]/), cart.search(/data-cart-confirm[\s>]/));

describe("خطوة الدفع", () => {
  it("أربع حقول: الاسم، الموبايل، المحافظة، العنوان", () => {
    for (const id of ["nm", "ph", "gov", "ad"]) expect(form).toContain(`id="${id}"`);
    // The two that were dropped: the second phone box and the email.
    expect(form).not.toContain('id="ph2"');
    expect(form).not.toContain('id="em"');
    expect(cart).not.toContain("phoneAgain");
  });

  it("كود الخصم تحت البيانات، مش فوقها", () => {
    expect(form.indexOf('id="code"')).toBeGreaterThan(form.indexOf('id="ad"'));
  });

  it("الزرار فعّال وارتفاعه 48، واللي ناقص بيتقال بالاسم", () => {
    expect(form).toContain("minHeight: 48");
    // Disabled only while a request is in flight — never because a box is empty.
    expect(form).toMatch(/disabled=\{busy\}/);
    expect(form).not.toContain("disabled={busy ||");
    // The press names the field.
    // القرار بقى في `buyFormCheck` (دالة واحدة للشيك أوت وصفحة المنتج) — الحارس بيتأكد إن الشيك أوت
    // بيستعملها وبيترجم نتيجتها لاسم الخانة اللي الشاشة بتناديه.
    expect(form).toContain("buyFormCheck({");
    expect(form).toContain("CART_FIELD_LABEL[refusal.field]");
    expect(form).toContain("setMissing(empty)");
    expect(form).toContain("data-cart-missing");
  });

  it("الموبايل لسه بيتحقق، مرة واحدة", () => {
    expect(cart).toContain("isEgyptMobile(normalizePhone(phone))");
    expect(form).toContain("MOBILE_HINT");
  });
});
