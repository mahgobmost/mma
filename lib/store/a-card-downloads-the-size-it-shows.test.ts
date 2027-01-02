import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { imageSrcSet } from "../../components/store/product-image";

describe("الكارت بينزّل مقاس السلوت", () => {
  it("srcSet من النسخ الموجودة بس", () => {
    expect(imageSrcSet("https://x/a.webp", "https://x/a-390.webp", "https://x/a-800.webp")).toBe(
      "https://x/a-390.webp 390w, https://x/a-800.webp 800w, https://x/a.webp 1600w",
    );
    // نسخة ناقصة مابتدخلش القايمة — مفيش رابط ٤٠٤ بيتطلب.
    expect(imageSrcSet("https://x/a.webp", null, "https://x/a-800.webp")).toBe("https://x/a-800.webp 800w, https://x/a.webp 1600w");
    // صورة قديمة بلا نسخ: srcSet مش موجود، والـsrc لوحده بيشتغل.
    expect(imageSrcSet("https://x/a.webp", null, null)).toBeUndefined();
    expect(imageSrcSet("", "https://x/a-390.webp")).toBeUndefined();
  });
  it("الكارت بيمرّر النسختين للصورة", () => {
    const shelf = readFileSync("components/store/shelf.tsx", "utf8");
    expect(shelf).toContain("src390={product.image_390_url ?? null}");
    expect(shelf).toContain("src800={product.image_800_url ?? null}");
  });
  it("والرفع بيولّد التلاتة ويبعتها في نفس الطلب", () => {
    const upload = readFileSync("lib/store/upload-photo.ts", "utf8");
    expect(upload).toContain("toWebp390(file)");
    expect(upload).toContain('form.append("file390", tiny)');
    expect(upload).toContain('form.append("file800", small)');
    const route = readFileSync("app/api/store/media/route.ts", "utf8");
    expect(route).toContain('form.get("file390")');
    expect(route).toContain("url390");
  });
});
