import { describe, expect, it } from "vitest";
import { absoluteUrl, jsonLdScript, storeLdJson } from "./structured-data";

const BASE = "https://mma.mahgobmost.workers.dev";

describe("البيانات المنظّمة للمتجر", () => {
  it("بتقول إنها متجر، واسمه، وعنوانه — من غير أي حقل فاضي", () => {
    const data = storeLdJson({ brand: "متجر النور", slug: "noor", description: "مستلزمات البيت" });
    expect(data["@context"]).toBe("https://schema.org");
    expect(data["@type"]).toBe("Store");
    expect(data.name).toBe("متجر النور");
    expect(data.url).toBe(`${BASE}/s/noor`);
    expect(data["@id"]).toBe(`${BASE}/s/noor#store`);
    expect(data.description).toBe("مستلزمات البيت");
    // مفيش مفتاح بقيمة فاضية: الحقل الغائب بيتشال، مايتكتبش `""` ولا `null`.
    for (const [key, value] of Object.entries(data)) {
      expect(value, key).not.toBe("");
      expect(value, key).not.toBeNull();
      expect(value, key).not.toBeUndefined();
    }
  });

  it("من غير رقم منشور مفيش رقم — ومفيش رقم مخترع مكانه", () => {
    const data = storeLdJson({ brand: "متجر", slug: "s1", description: null });
    expect("telephone" in data).toBe(false);
    expect("email" in data).toBe(false);
    expect("image" in data).toBe(false);
    expect("areaServed" in data).toBe(false);
  });

  it("الرقم والعملة والمحافظات بيطلعوا من داتا المتجر لما تكون موجودة", () => {
    const data = storeLdJson({
      brand: "متجر",
      slug: "s1",
      description: null,
      telephone: " 0106 129 9836 ",
      currency: "egp",
      areas: ["القاهرة", "الجيزة", "القاهرة"],
    });
    expect(data.telephone).toBe("0106 129 9836");
    expect(data.currenciesAccepted).toBe("EGP");
    expect(data.areaServed).toEqual([
      { "@type": "AdministrativeArea", name: "القاهرة" },
      { "@type": "AdministrativeArea", name: "الجيزة" },
    ]);
  });

  it("الصور مطلقة ومكرّرة مرة واحدة — النسبية بتكمّل على أصل الموقع", () => {
    expect(absoluteUrl(BASE, "/uploads/a.jpg")).toBe(`${BASE}/uploads/a.jpg`);
    expect(absoluteUrl(BASE, "https://cdn.example.com/b.jpg")).toBe("https://cdn.example.com/b.jpg");
    const data = storeLdJson({
      brand: "متجر",
      slug: "s1",
      description: null,
      images: ["/uploads/a.jpg", "/uploads/a.jpg", "https://cdn.example.com/b.jpg", "", null],
    });
    expect(data.image).toEqual([`${BASE}/uploads/a.jpg`, "https://cdn.example.com/b.jpg"]);
  });

  it("البلوك مايدّعيش حاجة مالهاش مصدر: مفيش سعر ولا تقييم ولا مراجعات", () => {
    const data = storeLdJson({
      brand: "متجر",
      slug: "s1",
      description: "وصف",
      images: ["/a.jpg"],
      telephone: "01000000000",
      areas: ["القاهرة"],
    });
    const allowed = new Set([
      "@context",
      "@type",
      "@id",
      "name",
      "url",
      "description",
      "image",
      "telephone",
      "email",
      "currenciesAccepted",
      "areaServed",
    ]);
    for (const key of Object.keys(data)) expect(allowed.has(key), key).toBe(true);
    expect("priceRange" in data).toBe(false);
    expect("aggregateRating" in data).toBe(false);
    expect("review" in data).toBe(false);
  });

  it("اسم فيه </script> مايقفلش الوسم — بيتهرّب", () => {
    const data = storeLdJson({ brand: '</script><script>alert(1)</script>', slug: "s1", description: null });
    const raw = jsonLdScript(data);
    expect(raw).not.toContain("</script>");
    expect(raw).not.toContain("<script>");
    // والنص بيتقرا زي ما هو بعد فك التهرّب.
    expect(JSON.parse(raw).name).toBe('</script><script>alert(1)</script>');
  });

  it("الاسم العربي بيتكتب زي ما هو — من غير تهريب أرقام ولا رموز", () => {
    const raw = jsonLdScript(storeLdJson({ brand: "زيت الزيتون", slug: "zayt", description: null }));
    expect(JSON.parse(raw).name).toBe("زيت الزيتون");
    expect(raw).toContain("زيت الزيتون");
  });
});
