// The upsell block has two ways to be filled: the merchant types the three lines, or she picks a
// product her store already lists. The pick has to be real — it moves the page, a hidden product takes
// the section off the page, and a product whose page states no price prints no price.
//
// These are the three cases the picker is allowed to claim, proven on the rendered page rather than on
// the resolver's return value.
import { describe, expect, it } from "vitest";
import { renderLanding, type RenderOptions } from "./render-options";
import type { LandingCopy, ProductFacts } from "./product";
import type { StoreProduct } from "./store-products";

const facts: ProductFacts = {
  name: "ساعة T Ultra",
  brand: "XTStores",
  price: 699,
  wasPrice: 1300,
  currency: "ج.م",
  images: ["https://example.invalid/one.jpg"],
  bundles: [],
  trust: ["شحن مجاني", "الدفع عند الاستلام"],
  specs: [{ label: "الحجم", value: "44" }],
  inBox: ["الساعة"],
  governorates: ["القاهرة"],
  freeShipping: true,
  cod: true,
  returnDays: 14,
  whatsapp: "201061299836",
  stock: 7,
};

const copy: LandingCopy = {
  headline: "ساعة T Ultra",
  subhead: "ساعة بشاشة كبيرة",
  benefits: ["ب"],
  faqs: [{ q: "س", a: "ج" }],
  ctas: ["اطلبيها"],
  closing: "اطلبيها النهاردة",
};

const bank = { headline: ["ساعة"], subhead: ["ساعة"], offer: ["عرض"], cta: ["اطلبيها"], trust: ["ث"], closing: ["اطلبيها"] };

const product = (over: Partial<StoreProduct> = {}): StoreProduct => ({
  id: "7c5d4947-11c0-41ee-a53b-4828702e9995",
  name: "ساعة T Ultra حريمي بالهدايا",
  price: 1300,
  salePrice: 699,
  displayedPrice: 699,
  currency: "EGP",
  imageUrl: "https://example.invalid/watch.png",
  productUrl: "https://xtstores.online/products/SMARTWATCH",
  active: true,
  ...over,
});

const render = (options: Partial<RenderOptions>) => renderLanding(facts, copy, bank, { offerEndsAt: "2099-12-31", ...options }).html;
const upsellSection = (html: string) => html.slice(html.indexOf('class="upsell"'), html.indexOf("</section>", html.indexOf('class="upsell"')) + 10);

describe("the upsell product picker", () => {
  it("moves the page: the picked product's own name, price and link are what the block prints", () => {
    const typed = render({ upsellName: "منتج مكتوب بالإيد", upsellHref: "https://example.invalid/manual" });
    const picked = render({ upsellProduct: product().id, products: [product()], upsellName: "منتج مكتوب بالإيد", upsellHref: "https://example.invalid/manual" });
    expect(picked).not.toEqual(typed);
    const section = upsellSection(picked);
    expect(section).toContain("ساعة T Ultra حريمي بالهدايا");
    expect(section).toContain("xtstores.online/products/SMARTWATCH");
    // The price is the store's own displayed number, with the page's currency symbol.
    expect(section).toContain("699");
    expect(section).not.toContain("منتج مكتوب بالإيد");
  });

  it("takes the section off the page when the product is hidden in the store", () => {
    const hidden = product({ active: false });
    const html = render({ upsellProduct: hidden.id, products: [hidden], upsellName: "منتج مكتوب بالإيد", upsellHref: "https://example.invalid/manual" });
    expect(html).not.toContain('class="upsell"');
  });

  it("takes the section off the page when the picked id is not in the catalogue any more", () => {
    const html = render({ upsellProduct: "gone", products: [product()] });
    expect(html).not.toContain('class="upsell"');
  });

  it("prints no price when the store states none, instead of inventing one", () => {
    const noPrice = product({ price: null, salePrice: null, displayedPrice: null });
    const section = upsellSection(render({ upsellProduct: noPrice.id, products: [noPrice] }));
    expect(section).toContain("ساعة T Ultra حريمي بالهدايا");
    expect(section).not.toContain("upprice");
  });

  it("leaves the typed lines exactly as they were when nothing is picked", () => {
    const html = render({ upsellName: "منتج مكتوب بالإيد", upsellPrice: "200 ج.م", upsellHref: "https://example.invalid/manual" });
    const section = upsellSection(html);
    expect(section).toContain("منتج مكتوب بالإيد");
    expect(section).toContain("200 ج.م");
  });
});
