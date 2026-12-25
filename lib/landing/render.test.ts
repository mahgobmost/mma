import { describe, expect, it } from "vitest";
import { checkSlots, escapeHtml, renderLanding, SLOTS } from "./render";

const full = {
  headline: "ساعة تشبه اللي في الصور",
  subhead: "T Ultra بتصميم فخم وبطارية تكفي يومك",
  benefit_1: "شاشة واضحة في الشمس",
  benefit_2: "بطارية يوم كامل",
  benefit_3: "ضمان سنة",
  proof: "أكثر من ٤٠٠ عميل طلبوا الشهر اللي فات",
  offer: "خصم ٥٠ جنيه بكوبون SAVE10 + شحن مجاني",
  price: "٦٩٩ جنيه",
  guarantee: "استبدال أو استرجاع خلال ١٤ يوم",
  faq_1: "الشحن بياخد قد إيه؟ ٢–٥ أيام عمل.",
  faq_2: "الدفع إزاي؟ عند الاستلام.",
  cta: "اطلب دلوقتي",
};

const facts = {
  brandName: "XT Stores",
  ctaHref: "https://xtstores.online/order",
  productName: "T Ultra",
  imageUrl: "https://xtstores.online/ultra.jpg",
  price: "٦٩٩ جنيه",
  compareAt: "١٣٠٠ جنيه",
  bundles: ["اتنين بـ١٢٩٩ جنيه", "تلاتة بـ١٩٤٩ جنيه"],
  shippingNote: "شحن مجاني لكل المحافظات",
};

describe("the landing page is a template, not model HTML", () => {
  it("renders every section when the slots are filled", () => {
    const checked = checkSlots(full);
    expect(checked.ok).toBe(true);
    const page = renderLanding(checked.values, facts, checked.missing);
    expect(page.omitted).toEqual([]);
    expect(page.html).toContain("<!doctype html>");
    expect(page.html).toContain("٦٩٩ جنيه");
    expect(page.html).toContain(facts.ctaHref);
    expect(page.html).toContain("شحن مجاني لكل المحافظات");
    expect(page.html).toContain("اتنين بـ١٢٩٩ جنيه");
    expect(page.html).toContain(facts.imageUrl);
    expect(page.html).toContain("<details>");
  });

  it("escapes anything that looks like markup instead of inserting it", () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe("&lt;script&gt;alert(1)&lt;/script&gt;");
    const checked = checkSlots({ ...full, headline: "ساعة <b>فخمة</b>" });
    expect(checked.errors.join(" ")).toContain("slot_markup");
    expect(checked.values.headline).toBeUndefined();
  });

  it("drops a section it cannot fill and keeps the page whole", () => {
    const checked = checkSlots({ ...full, proof: "", faq_1: "", faq_2: "" });
    const page = renderLanding(checked.values, facts, checked.missing);
    expect(page.omitted).toContain("proof");
    expect(page.omitted).toContain("faq");
    expect(page.html).toContain("</html>");
    expect(page.html).not.toContain("class=\"proof\"");
  });

  it("names the question for every slot it had to drop", () => {
    const checked = checkSlots({ ...full, guarantee: "" });
    const page = renderLanding(checked.values, facts, checked.missing);
    expect(page.questions.join(" ")).toContain("الضمان أو سياسة الاسترجاع");
  });

  it("refuses a page with no headline or no price: those are not optional", () => {
    expect(checkSlots({ ...full, headline: "" }).ok).toBe(false);
    expect(checkSlots({ ...full, price: "" }).ok).toBe(false);
    expect(checkSlots({ ...full, cta: "" }).ok).toBe(false);
  });

  it("treats a 400-character headline as a broken slot, not a headline", () => {
    const long = "ا".repeat(SLOTS[0]!.maxChars + 1);
    const checked = checkSlots({ ...full, headline: long });
    expect(checked.errors.join(" ")).toContain("slot_too_long");
    expect(checked.ok).toBe(false);
  });
});
