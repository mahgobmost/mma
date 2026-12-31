// The shop addressed the shopper as a woman on some lines and a man on others.
//
// «اختاري المحافظة» in the checkout, «ضيفيه للسلة» on the product, «اكتب تقييمك» on the review form — one
// shop, two voices, and a shopper who notices it stops believing the page was written for her. The
// storefront addresses the shopper in the masculine; the merchant's own dashboard keeps its own voice and
// is not covered here.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dir = join(process.cwd(), "components/store");
/** The merchant's own screens are not the storefront: the app talks to her in the feminine on purpose. */
const MERCHANT_SCREENS = new Set(["store-settings.tsx"]);
const shopperFiles = readdirSync(dir).filter((file) => file.endsWith(".tsx") && !MERCHANT_SCREENS.has(file));
const source = shopperFiles.map((file) => readFileSync(join(dir, file), "utf8")).join("\n");

/** The feminine address forms the storefront used to carry. */
const FEMININE = ["اختاري", "راجعي", "شوفي", "أكّدي", "جرّبي", "كمّلي", "ابدأي", "دوري", "اكتبي", "كلّمينا", "تعرّفي", "بتدفعي"];

describe("المتجر بيتكلم بصوت واحد", () => {
  it("مفيش مخاطبة بالمؤنث للشاري في أي شاشة متجر", () => {
    for (const word of FEMININE) expect(source, `لسه فيه «${word}»`).not.toContain(word);
  });

  it("المخاطبة بالمذكر موجودة فعلًا (مش شيل وبس)", () => {
    expect(source).toContain("اختار المحافظة");
    expect(source).toContain("كمّل");
    expect(source).toContain("كلّمنا");
  });

  it("شاشة إعدادات المتجر مستثناة — دي مخاطبة التاجرة مش الشاري", () => {
    const settings = readFileSync(join(dir, "store-settings.tsx"), "utf8");
    expect(settings).toContain("اختاري");
  });
});
