// The customer held «1» and the tracking page asked her to cut eight characters out of a link.
//
// The order number she is given is the shop's own short number, on the thank-you page and in the
// merchant's list. The tracking page told her the number was «أول 8 حروف من اللينك» and its field showed a
// uuid fragment as the example — a number nobody had. The lookup now takes the number she has, so the
// words have to say that.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const form = readFileSync(join(process.cwd(), "components/store/track-form.tsx"), "utf8");

describe("التتبّع بيطلب الرقم اللي في إيد العميل", () => {
  it("بيقول «رقم الأوردر اللي في رسالة التأكيد»", () => {
    expect(form).toContain("رقم الأوردر اللي في رسالة التأكيد");
  });

  it("مابيطلبش من العميل يقص حروف من اللينك", () => {
    expect(form).not.toContain("8 حروف");
    expect(form).not.toContain("اللينك اللي وصلك");
  });

  it("مثال الحقل رقم قصير، مش جزء من uuid", () => {
    expect(form).toContain('placeholder="زي 12"');
    expect(form).not.toMatch(/placeholder="زي [0-9a-f]{6,}"/);
  });
});
