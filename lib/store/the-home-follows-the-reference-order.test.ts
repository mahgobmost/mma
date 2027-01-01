// الحارس: ترتيب الرئيسية زي المرجع، خمسة عشر بلوك بالظبط.
//
// ١ بار إعلان · ٢ هيدر · ٣ هيرو · ٤ ماركي · ٥ كروت العروض · ٦ الأقسام · ٧–١٢ صف لكل مجموعة ·
// ١٣ الأسئلة + كارت واتساب · ١٤ الفيديوهات · ١٥ الفوتر.
//
// اللي اتشال بقرار: «وصل حديثًا» و«الأكتر طلبًا» و«كل الرف» — تلات رفوف لنفس المنتجات تحت تلات عناوين
// بتخلّي المتجر يبان مبضّض الصفحة. الرفوف بقت صفوف المجموعات بس، وسلايدر بالعرض على كل مقاس.
//
// والقاعدة الحاكمة زي ما هي: كل رقم معروض من بيانات المتجر. كارت عرض بلا خصم حقيقي مايظهرش، ومجموعة
// بلا صورة مايظهرش لها دايرة، ومفيش وصف ولا أيقونة مخترعة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { discountPercent, offerOf } from "@/components/store/offer-cards";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const page = read("app/s/[slug]/page.tsx");
const shelf = read("components/store/shelf.tsx");
const sections = read("components/store/sections.tsx");
const shell = read("components/store/shell.tsx");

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
    expect(page.split("<StoreMarquee").length - 1).toBe(1);
  });

  it("الأسئلة بعد الرفوف، والفوتر بعد الأسئلة", () => {
    const main = page.indexOf("<main style={{ flex: 1");
    const blocks = page.indexOf("<StoreSections");
    const footer = page.indexOf("<StoreFooter");
    expect(blocks).toBeGreaterThan(main);
    expect(footer).toBeGreaterThan(blocks);
  });

  it("مفيش رفوف زيادة: لا وصل حديثًا ولا الأكتر طلبًا ولا كل الرف ولا كمّل اللوك", () => {
    for (const gone of ["وصل حديثًا", "الأكتر طلبًا", "كل الرف", "كمّل اللوك"]) {
      expect(page).not.toContain(gone);
    }
  });

  it("صف لكل مجموعة، بحد أقصى ٦", () => {
    expect(page).toContain(".slice(0, 6)");
    expect(page).toContain("<Shelf");
    expect(page).toContain("snap");
  });

  it("مقاسات البلوكات زي المرجع، على الشاشة الكبيرة بس", () => {
    // محفوظة كـmin-height مش ارتفاع مثبّت: محتوى أطول بيكمّل براحته، والموبايل بيقاس بالمحتوى.
    expect(page).toContain(".st-offers{min-height:744px}");
    expect(page).toContain(".st-cats{min-height:238px}");
    expect(page).toContain(".st-shelf{min-height:598px}");
    expect(page).toContain(".st-faq{min-height:536px}");
    expect(page).toContain("@media (min-width:1024px)");
  });
});

describe("الصفوف", () => {
  it("سلايدر بالعرض على كل مقاس، ٤ كروت في الشاشة الكبيرة", () => {
    expect(shelf).toContain(".st-shelf-snap{display:flex!important");
    expect(shelf).toContain("scroll-snap-type:x proximity");
    expect(shelf).toContain("flex:0 0 calc(25% - 12px)");
  });

  it("السحب جوه الصف، ومفيش هامش سالب يعمل سكرول أفقي للصفحة", () => {
    expect(shelf).toContain("overscroll-behavior-x:contain");
    expect(shelf).toContain("margin-inline:0");
    expect(shelf).not.toMatch(/margin-inline:\s*-\d/);
  });
});

describe("الأسئلة وكارت واتساب", () => {
  it("الكارت بيظهر بالرقم اللي التاجر نشره بس", () => {
    expect(sections).toContain("whatsappHref(whatsapp)");
    expect(sections).toContain("whatsapp?: string | null");
    expect(sections).toContain("لسه عندك سؤال؟");
  });

  it("العنوان بكلامنا، مش عنوان المرجع", () => {
    expect(sections).toContain("أسئلة شائعة");
    expect(sections).not.toContain("أسئلة بتدور في بالك");
  });
});

describe("الفوتر", () => {
  it("تلات أعمدة: تسوق · خدمة العملاء · تواصل معانا", () => {
    expect(shell).toContain('{ title: "تسوق", links: shop }');
    expect(shell).toContain('{ title: "خدمة العملاء", links: help }');
    expect(shell).toContain('{ title: "تواصل معانا", links: about }');
    // «تابعنا» بلا حسابات سوشيال وعد فاضي: العمود بيسرد صفحات المتجر الحقيقية.
    expect(shell).not.toContain('{ title: "تابعنا"');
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

  it("عنوان ظاهر فوق الشريط، مش aria-label بس", () => {
    const cards = read("components/store/offer-cards.tsx");
    expect(cards).toContain('className="st-offers-title"');
    expect(cards).toContain("<h2");
  });
});

describe("دوائر الأقسام", () => {
  it("صورة المجموعة في دايرة، ومجموعة بلا صورة بتتشال", () => {
    const cats = read("components/store/category-circles.tsx");
    expect(cats).toContain("border-radius:999px");
    expect(cats).toContain("filter((tile) => Boolean(tile.image))");
    expect(cats).not.toMatch(/icon|svg/i);
  });

  it("عنوانها بكلامنا", () => {
    const cats = read("components/store/category-circles.tsx");
    expect(cats).toContain("أقسام المتجر");
    expect(cats).not.toContain("تسوق حسب القسم");
  });
});
