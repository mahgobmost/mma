// «دوست «راجع الأوردر» ومعملش حاجة» — الزرار اللي بيمنع الإرسال لازم يقول إيه الناقص، ويعلم على الحقل،
// ويوصّل المستخدم ليه لو تحت الشاشة. أي فورم بيمنع الإرسال من غير سبب مقروء = عميل بيسيب المتجر.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const cart = readFileSync(join(process.cwd(), "components/store/cart-client.tsx"), "utf8");

function forms(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...forms(path));
    else if (name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

describe("الفورم اللي بيمنع الإرسال بيقول ليه", () => {
  it("السلة بتعلم على الحقل الناقص", () => {
    expect(cart).toContain('data-cart-missing');
    expect(cart).toMatch(/aria-invalid=\{missing === "العنوان"\}/);
  });

  it("وبتوصّل المستخدم للحقل — scroll وfocus", () => {
    expect(cart).toContain("scrollIntoView");
    expect(cart).toContain(".focus(");
  });

  it("والرسالة بتتقال لقارئ الشاشة كمان", () => {
    expect(cart).toContain('role="alert"');
  });

  it("والرسالة جنب الحقل نفسه، مش تحت الزرار", () => {
    // الرسالة كانت سطر واحد تحت «راجع الأوردر»، والحقل الغلط فوق الشاشة بمسافة كبيرة.
    const nearField = cart.match(/data-cart-missing/g) ?? [];
    expect(nearField.length).toBeGreaterThanOrEqual(4);
    const afterButton = cart.slice(cart.indexOf("data-cart-quote"), cart.indexOf("رجوع للسلة"));
    expect(afterButton).not.toContain("data-cart-missing");
  });

  it("وكل صفحة متجر عام فيها فورم بتمنع الإرسال، فيها رسالة سبب", () => {
    const silent: string[] = [];
    for (const file of forms(join(process.cwd(), "components/store"))) {
      const source = readFileSync(file, "utf8");
      // زرار بيوقف الإرسال: `disabled` على زرار جوّه فورم، أو return مبكر قبل fetch.
      const blocks = /return;\s*\n\s*\}\s*\n\s*(?:void\s+)?(?:post|submit|place)/.test(source);
      if (!blocks) continue;
      const says = /(role="alert"|data-[\w-]*missing|setNote\(|setMissing\()/.test(source);
      if (!says) silent.push(file.replace(process.cwd() + "/", ""));
    }
    expect(silent, `فورم بيمنع الإرسال من غير سبب:\n${silent.join("\n")}`).toEqual([]);
  });
});
