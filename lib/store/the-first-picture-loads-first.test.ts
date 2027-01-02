// الصورة اللي الزائر بيشوفها الأول بتتطلب الأول.
//
// مقيس على الحي (٣٩٠px): عنصر الـLCP هو `img.st-hero-photo`، وبيوصل عند ١٤٢٠ms، والـLCP كله ١٤٤٤ms.
// الصورة نفسها ٨٥KB و١٢٠٠×١٨٠٠ — مش تقيلة بطبيعتها. اللي بيأخّرها إن المتصفح بيكتشفها بعد ما يقرا
// الهيدر والإنترو والرف (عشرات الكيلوبايتات من المستند)، وإن الصفحة بتستنى ست قرايات من قاعدة البيانات
// ورا بعض قبل أول بايت HTML. الحارس ده بيمسك التلاتة: preconnect · preload · أولوية عالية + lazy للباقي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(join(process.cwd(), file), "utf8");
const hero = read("components/store/hero.tsx");
const layout = read("app/layout.tsx");
const page = read("app/s/[slug]/page.tsx");

describe("أول صورة في الصفحة", () => {
  it("الهيرو بيطلبها preload من أول المستند", () => {
    expect(hero).toContain('rel="preload"');
    expect(hero).toContain('as="image"');
    expect(hero).toContain('fetchPriority="high"');
  });

  it("الصورة نفسها عالية الأولوية ومش lazy", () => {
    const band = /className="st-hero-photo"[\s\S]{0,600}?\/>/.exec(hero)?.[0] ?? "";
    expect(band).toContain('fetchPriority="high"');
    expect(band).toContain('loading="eager"');
    expect(band).toContain('decoding="async"');
  });

  it("الباقي بيستنى: الصور التانية lazy", () => {
    // الصور اللي تحت أول شاشة مش بتزاحم اللي فوقها على نفس الشبكة.
    expect(hero).toContain('loading={priority ? "eager" : "lazy"}');
    // كروت المنتجات lazy افتراضيًا، وأول صورة في الصفحة بس هي اللي بتاخد `eager` + أولوية عالية.
    const card = read("components/store/product-image.tsx");
    expect(card).toContain('loading={priority ? "eager" : "lazy"}');
    expect(card).toContain('fetchPriority={priority ? "high" : "auto"}');
  });

  it("الاتصال بأصل الصور بيتفتح من الهيدر (أصل تاني = DNS + TLS)", () => {
    expect(layout).toContain('rel="preconnect"');
    expect(layout).toContain('rel="dns-prefetch"');
    expect(layout).toContain("crossOrigin");
  });

  it("قرايات الصفحة بتبدأ مع بعض، مش واحدة ورا التانية", () => {
    // Six independent reads: currency, catalogue, sold counts, groups, motion, pixels.
    // «العملة» بقت `pricing` (العملة + قايمة التبديل) في نفس `Promise.all` — قراية واحدة لصف المتجر.
    const wait = /const \[(?:shopCurrencyCode|pricing), products(?:, sold)?, groups, motion, pixels(?:, options)?\] = await Promise\.all\(\[/.exec(page);
    expect(wait).not.toBeNull();
    // ولا واحدة منهم لسه بتستنى التانية في سطر لوحده.
    expect(page).not.toMatch(/await storeCurrency\(slug\)/);
    expect(page).not.toMatch(/await collectionsFor\(/);
    expect(page).not.toMatch(/await storeMotion\(slug\)/);
    expect(page).not.toMatch(/await storePixels\(slug\)/);
  });
});
