// كود الخصم بيتحسب على الشحن، فالسؤال عن المحافظة سؤال قبل الطلب.
//
// «طبّقي» بمحافظة فاضية كان بيروح للسيرفر ويرجع «مش بنوصّل لمحافظة دلوقتي — كلّمنا ونجهّزلك الشحن»:
// جملة عن الشحن لخانة فاضية، والعميل يفتكر إن المتجر مابيوصلش. المكان الصح للسؤال هو الـselect نفسه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const form = readFileSync(join(process.cwd(), "app/s/[slug]/p/[id]/buy-form.tsx"), "utf8");

describe("تطبيق كود الخصم", () => {
  it("بمحافظة فاضية: بيوقف ويسأل عن المحافظة قبل ما يبعت", () => {
    const apply = form.slice(form.indexOf("async function applyCoupon()"), form.indexOf("async function applyCoupon()") + 1200);
    const guard = apply.indexOf('if (!governorate)');
    expect(guard).toBeGreaterThan(0);
    // الحارس قبل الـfetch: مفيش طلب بيتعمل عشان يترفض.
    expect(guard).toBeLessThan(apply.indexOf('fetch("/api/store/order"'));
    expect(apply).toContain('setRefused("governorate")');
  });

  it("الـselect بيعلّم إنه ناقص، والجملة تحت الخانة هي جملة المحافظة", () => {
    expect(form).toContain('aria-invalid={refused === "governorate"}');
    expect(form).toContain("BUY_REFUSALS.governorate");
  });
});
