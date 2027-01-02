// صفحة المنتج والرئيسية على إحساس المرجع، بكودنا وبياناتنا.
//
// المرجع (`vontx.com`) بيفتح صفحة المنتج بكارت سعر غامق فوق زرين، وشرائح ثقة تحتهم، وعدّاد استعجال،
// وكروس-سيل، وأربع أكورديونات، وحاسبة شحن. والرئيسية بشريط أقسام ملوّن وصفقة اليوم وشريط سفلي.
//
// اللي بيحرسه الملف ده: كل رقم معروض جاي من بيانات المتجر، وكل بلوك ليه محتوى حقيقي — والعدّادات
// بتعدّ لوقت التاجر كتبه، مش لوقت من عندنا.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { countdownLabel, cutoffHourFrom, minutesUntilCutoff } from "@/components/store/order-countdown";
import { bestDeal, dealCountdown } from "@/components/store/deal-of-day";
import { discountPercent } from "@/components/store/offer-cards";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const pdp = read("app/s/[slug]/p/[id]/page.tsx");
const home = read("app/s/[slug]/page.tsx");
const buy = read("components/store/add-to-cart.tsx");
const bar = read("components/store/bottom-bar.tsx");

describe("كارت السعر الغامق", () => {
  it("غامق، والسعر القديم مشطوب، والخصم من الرقمين", () => {
    const card = read("components/store/price-card.tsx");
    expect(card).toContain("background: theme.ink");
    expect(card).toContain("textDecoration: \"line-through\"");
    expect(card).toContain("discountPercent(wasPrice");
    // النسبة بتتحسب، مش مكتوبة.
    expect(discountPercent(600, 199)).toBe(67);
    expect(discountPercent(null, 199)).toBeNull();
  });

  it("بيتحرك مع الخيار المتختار", () => {
    const card = read("components/store/price-card.tsx");
    expect(card).toContain("VARIANT_EVENT");
    expect(card).toContain("const now = chosen ?? price;");
  });

  it("صفحة المنتج بتستخدمه", () => {
    expect(pdp).toContain("<PriceCard");
  });
});

describe("العدّادات", () => {
  it("العدّاد بيعدّ لساعة التاجر، ومفيش ساعة = مفيش عدّاد", () => {
    expect(cutoffHourFrom(18)).toBe(18);
    expect(cutoffHourFrom("17")).toBe(17);
    expect(cutoffHourFrom(null)).toBeNull();
    expect(cutoffHourFrom("مش رقم")).toBeNull();
    expect(cutoffHourFrom(25)).toBeNull();
    expect(cutoffHourFrom(-1)).toBeNull();
  });

  it("الدقايق لوقت القطع، والكلام اللي بيتعرض", () => {
    // تاريخ محلي: `setHours` بيشتغل بتوقيت الجهاز، فاختبار بتوقيت ثابت بيفضل أخضر على أي جهاز.
    const now = new Date(2027, 0, 2, 15, 40, 0);
    expect(minutesUntilCutoff(now, 18)).toBe(140);
    expect(countdownLabel(140)).toBe("اطلب خلال 2 س 20 د");
    expect(countdownLabel(45)).toBe("اطلب خلال 45 د");
    expect(countdownLabel(0)).toBe("الطلب النهارده قفل — بيطلع بكره");
  });

  it("صفقة اليوم: أكبر خصم حقيقي، ومفيش خصم = مفيش صفقة", () => {
    const deal = bestDeal([
      { id: "a", name: "أ", price: 500, currency: "EGP", image_url: null },
      { id: "b", name: "ب", price: 600, sale_price: 300, currency: "EGP", image_url: null },
      { id: "c", name: "ج", price: 1000, sale_price: 200, currency: "EGP", image_url: null },
    ]);
    expect(deal?.product.id).toBe("c");
    expect(deal?.percent).toBe(80);
    expect(bestDeal([{ id: "a", name: "أ", price: 500, currency: "EGP", image_url: null }])).toBeNull();
  });

  it("عدّاد العرض بيقف على تاريخ التاجر، ومابيخترعش وقت", () => {
    const now = new Date("2027-01-02T12:00:00+02:00");
    expect(dealCountdown("2027-01-03T12:00:00+02:00", now)).toBe("بينتهي خلال 1 يوم و0 س");
    expect(dealCountdown("2027-01-02T15:30:00+02:00", now)).toBe("بينتهي خلال 3 س 30 د");
    expect(dealCountdown(null, now)).toBeNull();
    expect(dealCountdown("2020-01-01T00:00:00+02:00", now)).toBeNull();
  });
});

describe("سطر الشحن على صفحة المنتج", () => {
  // الحاسبة كانت select تاني للمحافظة جنب اللي في الفورم — قرارين لنفس الحاجة. بقت سطر واحد بيقول
  // الحقيقة من نفس جدول الأسعار، والفورم هو اللي بيحسب الرقم النهائي.
  it("بيقرا نفس جدول الفورم، ومابيوعدش بسعر مش موجود", () => {
    expect(pdp).not.toContain("<ShippingCalc");
    expect(pdp).toContain("data-shipping-line");
    expect(pdp).toContain("const rateValues = Object.values(rates ?? {})");
    expect(pdp).toContain("الشحن بيتحدد من إعدادات المتجر");
  });
});

describe("الأكورديونات", () => {
  it("أربعة، وكل واحد بيتقري من داتا المتجر", () => {
    const details = read("components/store/pdp-details.tsx");
    for (const title of ["تفاصيل المنتج", "الشحن والاسترجاع", "المواصفات", "أسئلة"]) {
      expect(details).toContain(title);
    }
    // مفيش أكورديون فاضي: كل واحد بيتعرض بمحتواه بس.
    expect(details).toContain("const hasSpecs = specs.length > 0;");
    expect(details).toContain("if (!hasDescription && !hasShipping && !hasSpecs && !hasFaqs) return null;");
    expect(pdp).toContain("<ProductDetails");
  });
});

describe("الكروس-سيل", () => {
  it("من نفس المجموعة بس، ومن غير تكرار المنتج نفسه", () => {
    expect(pdp).toContain('title="محتاج معاه حاجة؟"');
    // الصف بيتقرا من نفس المجموعة، وبلا المنتج اللي العميل واقف عليه.
    expect(pdp).toContain('const sameGroup = (row.collection ?? "").trim();');
    expect(pdp).toContain('.eq("collection", sameGroup)');
    expect(pdp).toContain('.neq("id", row.id)');
    // مفيش مجموعة = مفيش قراية أصلًا (الشرط على `sameGroup`)، ومفيش صف من عندنا.
    expect(pdp).toMatch(/const crossRead = sameGroup[\s\S]{0,400}?: null;/);
    // الشرط على الصفوف اللي جاية من القراية نفسها، والنسختين بتيجي بعدها من الإثراء (قراية تانية).
    expect(pdp).toMatch(/const crossCopies = await enrichCopies\(sb, \(\(crossRead\?\.data \?\? \[\]\) as CrossRow\[\]\)\.filter\(\(item\) => Boolean\(item\?\.id\)\)\);/);
    expect(pdp).toContain("const crossSell: CrossRow[] = crossCopies.rows;");
  });
});

describe("الرئيسية", () => {
  it("شريط الأقسام الملوّن، وشرائح الموبايل من نفس المكوّن", () => {
    const dept = read("components/store/dept-bar.tsx");
    expect(home).toContain("<DeptBar");
    expect(dept).toContain("background:color-mix(in srgb, var(--st-accent) 10%, var(--st-paper))");
    expect(dept).toContain("@media (max-width:640px)");
    expect(dept).toContain("border-radius:999px");
    // قسم مالوش منتجات مايظهرش.
    expect(dept).toContain("depts.filter((dept) => dept.count > 0)");
  });

  it("صفقة اليوم: مفيش عنصر بلوك جوه عنصر سطري", () => {
    // الصورة مكوّن بيرسم `div`، و`div` جوه `span` بيكسر التخطيط في بعض المتصفحات.
    const deal = read("components/store/deal-of-day.tsx");
    expect(deal).toContain('<div className="st-deal-media">');
    expect(deal).not.toContain('<span className="st-deal-media">');
  });

  it("صفقة اليوم على الرئيسية", () => {
    expect(home).toContain("<DealOfDay");
    expect(home).toContain("bestDeal(rows)");
    expect(home).toContain("dealEndsAt");
  });
});

describe("حدود الكمية والعلامات", () => {
  it("العدّاد بيمشي جوه حدود المتجر، مش لحد ٩٩", () => {
    const buy = read("components/store/add-to-cart.tsx");
    expect(buy).toContain("minQty = 1, maxQty = 99");
    expect(buy).toContain("useState(Math.max(1, minQty))");
    expect(buy).toContain("Math.min(maxQty, current + 1)");
    expect(pdp).toContain("minQty={qtyLimits.min} maxQty={qtyLimits.max}");
  });

  it("علامة الأكورديون بتتقلب لما يتفتح، ومفيش مثلث مزدوج", () => {
    const details = read("components/store/pdp-details.tsx");
    expect(details).toContain("[data-pdp-accordion]>summary::-webkit-details-marker{display:none}");
    expect(details).toContain("[data-pdp-accordion][open]>summary>span[aria-hidden]{transform:rotate(45deg)}");
  });

  it("بروكسي الصور مابيبعتش طول محتوى فاضي", () => {
    const route = read("app/api/store/img/route.ts");
    expect(route).toContain('if (length) headers["content-length"] = length;');
    expect(route).not.toContain('"content-length": upstream.headers.get("content-length") ?? ""');
  });
});

describe("الشريط السفلي", () => {
  it("بيظهر على الديسكتوب كمان، والمساحة محفوظة تحته", () => {
    expect(bar).toContain("@media (min-width:1024px)");
    expect(bar).toContain("body:has(.st-bottombar){padding-bottom:52px}");
  });
});

describe("ألوان الزرارين", () => {
  it("من الثيم مش من هيكس مثبّت في كومبوننت مشترك", () => {
    // أي متجر أكسنت بتاعه أخضر لازم يطلعله زر أخضر، مش أحمر متثبّت.
    expect(buy).toContain("var(--st-ink, ${theme.ink})");
    expect(buy).toContain("var(--st-product-buy-bg, ${theme.accent})");
    expect(buy).not.toContain('background: "#141414"');
    expect(buy).not.toContain('background: "#C62828"');
  });
});
