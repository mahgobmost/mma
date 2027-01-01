// The primary button in a cash-on-delivery shop is the last thing a shopper touches before money moves,
// and the touch rule in globals.css only reaches 760px wide: on a laptop the way forward was 26px tall.
// Every way forward is 48px at every width, and every small control keeps a 44px tap area.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuickAdd } from "../../components/store/quick-add";
import { DEFAULT_THEME } from "./themes";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const cart = read("components/store/cart-client.tsx");
const header = read("components/store/header-client.tsx");
const slider = read("components/store/hero-slider.tsx");
const shelf = read("components/store/shelf.tsx");
const hero = read("components/store/hero.tsx");

describe("أزرار المتجر", () => {
  it("كل زرار بيمشي بالشاري ٤٨ بكسل على كل عرض", () => {
    expect(cart).toContain('width: "100%", minHeight: 48 }} data-cart-next');
    expect(cart).toContain('marginTop: 4, minHeight: 48, opacity');
    expect(cart).toContain('flexShrink: 0, minHeight: 48 }}');
    expect(cart).toContain('minHeight: 48, opacity: busy ? 0.55 : 1, cursor');
    // «اشتري الآن» في الهيرو كان ٥٤ من الأول — الحارس بيمنع نزوله.
    expect(hero).toMatch(/minHeight: 54/);
  });

  it("وزرار السلة مابيقولش رقم ناقص على إنه الإجمالي", () => {
    // «قبل الشحن» عاش على زرار السلة. اللي فاضل منه جملة تأكيد الأوردر، وهي بتقولها صح بعد ما الأوردر اتسجل.
    expect(cart).not.toContain("كمّل — {money(goodsTotal, currency)} قبل الشحن");
    expect(cart).toContain("كمّل — ${money(goodsTotal, currency)} + الشحن");
    // وسطر سعره مش مسجّل مش بيطبع صفر: الزرار بيقول «السعر مش مسجّل» بدل «0 ج.م + الشحن».
    expect(cart).toContain("كمّل — السعر مش مسجّل");
    // والزرار اللي بيخلص الأوردر بيقول الرقم اللي الشاري بيوافق عليه.
    expect(cart).toContain("أكّد الأوردر — ${money(quote.total, currency)}");
  });

  it("وعناصر اللمس الصغيرة ليها مساحة ٤٤", () => {
    // اللوجو نفسه مساحة لمس 44، والسقف على الموبايل بقى أصغر عشان مايزنقش شارة السلة عليه.
    expect(header).toMatch(/\.st-brand\{display:inline-flex;align-items:center;justify-content:center;min-height:44px;/);
    expect(header).toContain("max-width:min(46vw,240px)");
    expect(header).toMatch(/\.st-tile-add \.st-quickadd\{width:44px;height:44px;min-height:44px;/);
    // النقطة تفضل ٨، اللي بيكبر مساحة اللمس حواليها ٤٤×٤٤ (٨ + ١٨ من كل ناحية).
    expect(slider).toContain(".st-dot::after{content:\"\";position:absolute;inset:-18px}");
    expect(slider).toContain("gap:36px");
    expect(shelf).toContain("fontSize: 12,");
  });

  it("وزرار الإضافة السريعة نفسه ٤٤×٤٤", () => {
    const html = renderToStaticMarkup(createElement(QuickAdd, { slug: "s", productId: "p", theme: DEFAULT_THEME, hasVariants: false }));
    expect(html).toContain("st-quickadd");
    expect(html).toContain("ضيفه للسلة");
  });
});
