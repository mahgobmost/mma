// بيانات منظّمة: الحقل الغايب بيتشال، مفيش رقم مخترع، والتوفر من نفس كمية الصفحة.
import { describe, expect, it } from "vitest";
import { availableFor, productJsonLd } from "./structured-data";

const base = {
  name: "زيت جوز الهند البكر 500 مل",
  url: "https://shop.example/s/shop/p/abc",
  images: [],
  brand: "متجر تجربة",
  price: 185,
  currency: "EGP",
  available: true,
};

describe("ld+json للمنتج", () => {
  it("منتج بلا صور: مفيش حقل image خالص — مش مصفوفة فاضية", () => {
    const data = productJsonLd(base);
    expect("image" in data).toBe(false);
    expect(JSON.stringify(data)).not.toContain('"image"');
  });

  it("الصور الموجودة بتتكتب بالترتيب وبحد أقصى ٤", () => {
    const data = productJsonLd({ ...base, images: ["a", "b", "c", "d", "e"] });
    expect(data.image).toEqual(["a", "b", "c", "d"]);
  });

  it("السعر والعملة والتوفر من نفس الصفحة", () => {
    const data = productJsonLd({ ...base, available: false });
    expect(data.offers).toMatchObject({ "@type": "Offer", price: "185", priceCurrency: "EGP", availability: "https://schema.org/OutOfStock" });
  });

  it("منتج بلا سعر: مفيش offers — مش عرض بسعر فاضي", () => {
    const data = productJsonLd({ ...base, price: null });
    expect("offers" in data).toBe(false);
  });

  it("مفيش تقييمات: مفيش aggregateRating حتى لو المتوسط صفر", () => {
    expect("aggregateRating" in productJsonLd({ ...base, rating: { average: 0, count: 0 } })).toBe(false);
    expect("aggregateRating" in productJsonLd({ ...base, rating: null })).toBe(false);
  });

  it("تقييم حقيقي: بيتكتب بعدده ومتوسطه", () => {
    const data = productJsonLd({ ...base, rating: { average: 4.5, count: 3 } });
    expect(data.aggregateRating).toEqual({ "@type": "AggregateRating", ratingValue: "4.5", reviewCount: "3" });
  });

  it("الحقول الفاضية بتتشال: sku وdescription وbrand", () => {
    const data = productJsonLd({ ...base, sku: "  ", description: "", brand: "" });
    expect("sku" in data).toBe(false);
    expect("description" in data).toBe(false);
    expect("brand" in data).toBe(false);
  });

  it("الـJSON بيتقرا زي ما هو", () => {
    expect(() => JSON.parse(JSON.stringify(productJsonLd(base)))).not.toThrow();
  });
});

describe("التوفر", () => {
  it("خيارات متتبَّعة: متوفر لو واحد منهم فيه كمية", () => {
    expect(availableFor(0, [{ stock: 0 }, { stock: 2 }])).toBe(true);
    expect(availableFor(0, [{ stock: 0 }, { stock: 0 }])).toBe(false);
  });

  it("منتج بلا خيارات: كميته هي الحكم — صفر = خلص", () => {
    expect(availableFor(0, [])).toBe(false);
    expect(availableFor(3, [])).toBe(true);
  });

  it("منتج مش متتبَّع (كمية null) بيتباع", () => {
    expect(availableFor(null, [])).toBe(true);
  });
});
