// الحارس: ترتيب الرئيسية زي المرجع — ماركي ← كروت عروض ← أقسام ← صفوف تصنيف.
//
// القاعدة الحاكمة: كل رقم معروض من بيانات المتجر. كارت عرض بلا خصم حقيقي مايظهرش، ومجموعة بلا صورة
// مايظهرش لها دايرة، ومفيش وصف ولا أيقونة مخترعة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discountPercent, offerOf } from "@/components/store/offer-cards";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const page = read("app/s/[slug]/page.tsx");

describe("ترتيب الرئيسية", () => {
  it("الماركي بعد الهيرو، وبعده كروت العروض، وبعده الأقسام", () => {
    const marquee = page.indexOf("<StoreMarquee");
    const offers = page.indexOf("<OfferCards");
    const cats = page.indexOf("<CategoryCircles");
    const main = page.indexOf("<main style={{ flex: 1");
    expect(marquee).toBeGreaterThan(0);
    expect(offers).toBeGreaterThan(marquee);
    expect(cats).toBeGreaterThan(offers);
    expect(main).toBeGreaterThan(cats);
    // مفيش ماركي تاني في آخر الصفحة.
    expect(page.split("<StoreMarquee").length - 1).toBe(1);
  });

  it("صف لكل مجموعة، بحد أقصى ٦", () => {
    expect(page).toContain(".slice(0, 6)");
    expect(page).toContain("<Shelf");
    expect(page).toContain("snap");
  });
});

describe("كروت العروض", () => {
  it("النسبة بتتحسب من الرقمين، مش مكتوبة", () => {
    expect(discountPercent(600, 199)).toBe(67);
    expect(discountPercent(199, 600)).toBeNull();
    expect(discountPercent(null, 199)).toBeNull();
    expect(discountPercent(0, 0)).toBeNull();
  });

  it("منتج بلا خصم حقيقي مش داخل الشريط", () => {
    expect(offerOf({ id: "a", name: "x", price: 500, currency: "EGP", image_url: null })).toBeNull();
    expect(offerOf({ id: "b", name: "y", price: 600, sale_price: 199, currency: "EGP", image_url: null })).toEqual({ now: 199, was: 600, percent: 67 });
  });

  it("أربع كروت كحد أقصى، ومافيش وصف", () => {
    const cards = read("components/store/offer-cards.tsx");
    expect(cards).toContain(".slice(0, 4)");
    // التعليق بيقول «مفيش وصف مخترع» فالكلمة موجودة فيه؛ اللي بيتقاس إن الكارت مابيرسمش وصف.
    const visible = cards
      .replace(/\{\/\*[\s\S]*?\*\/\}/g, " ")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .replace(/^\s*\/\/.*$/gm, " ");
    expect(visible).not.toMatch(/description|وصف/);
  });

  it("على الموبايل سلايدر ٤٠٪ بـsnap", () => {
    const cards = read("components/store/offer-cards.tsx");
    expect(cards).toContain("scroll-snap-type:x mandatory");
    expect(cards).toContain("flex:0 0 calc(40% - 5px)");
  });
});

describe("دوائر الأقسام", () => {
  it("صورة المجموعة في دايرة، ومجموعة بلا صورة بتتشال", () => {
    const cats = read("components/store/category-circles.tsx");
    expect(cats).toContain("border-radius:999px");
    expect(cats).toContain("filter((tile) => Boolean(tile.image))");
    expect(cats).not.toMatch(/icon|svg/i);
  });
});
