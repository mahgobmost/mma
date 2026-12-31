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
const componentSource = shopperFiles.map((file) => readFileSync(join(dir, file), "utf8")).join("\n");

/**
 * The storefront is more than the components: the shopper's pages under `app/s/**`, the routes that answer
 * her while she shops, and the sentences the server writes for her. The first version of this guard read
 * `components/store` alone, so «ضيفيه للسلة» on the product button and «اعرضي حالة الأوردر» on the tracking
 * page stayed on the live shop while the test stayed green.
 */
const SHOPPER_ROUTES = [
  "app/api/store/order/route.ts",
  "app/api/store/cart/route.ts",
  "app/api/store/cart-order/route.ts",
  "lib/store/track.ts",
  "lib/store/policies.ts",
];
const pageSource = [
  ...readdirSync(join(process.cwd(), "app/s"), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".tsx") || file.endsWith(".ts"))
    .map((file) => readFileSync(join(process.cwd(), "app/s", file), "utf8")),
  ...SHOPPER_ROUTES.map((file) => readFileSync(join(process.cwd(), file), "utf8")),
].join("\n");
const source = `${componentSource}\n${pageSource}`;

/** The feminine address forms the storefront used to carry. */
const FEMININE = [
  "اختاري", "راجعي", "شوفي", "أكّدي", "جرّبي", "كمّلي", "ابدأي", "دوري", "اكتبي", "كلّمينا", "تعرّفي", "بتدفعي",
  // Found on the live shop after the first sweep: the product button, the tracking page and the order pages.
  "ضيفيه", "أطلبي", "اعرضي", "طلبتي", "طلبتيه", "عايزة", "محتاجة", "ليكي", "عليكي", "بيتك",
];

describe("المتجر بيتكلم بصوت واحد", () => {
  it("مفيش مخاطبة بالمؤنث للشاري في أي شاشة متجر", () => {
    for (const word of FEMININE) expect(source, `لسه فيه «${word}»`).not.toContain(word);
  });

  it("المخاطبة بالمذكر موجودة فعلًا (مش شيل وبس)", () => {
    expect(source).toContain("اختار المحافظة");
    expect(source).toContain("كمّل");
    expect(source).toContain("كلّمنا");
    // The two lines the live shop still carried: the product button and the tracking button.
    expect(source).toContain("ضيفه للسلة");
    expect(source).toContain("اعرض حالة الأوردر");
  });

  it("شاشة إعدادات المتجر مستثناة — دي مخاطبة التاجرة مش الشاري", () => {
    const settings = readFileSync(join(dir, "store-settings.tsx"), "utf8");
    expect(settings).toContain("اختاري");
  });
});
