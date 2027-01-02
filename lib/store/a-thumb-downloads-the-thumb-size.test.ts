// المصغّر بينزّل مقاس المصغّر.
//
// «شوفت قبل كده» كارت 132 بكسل، وكان بينزّل `image_url` الأصل (1600 بكسل على الحي) — نفس عيب الكارت
// الكبير بس في قايمة المتصفح. البيانات هنا من `localStorage`، فالحارس بيتشغّل على الدالة اللي بتبني
// المصادر، مش على الكود المصدري.
import { describe, expect, it } from "vitest";
import { readRecent, thumbSources } from "./recently-viewed";

const original = "https://cdn.example/landing-media/ws-1/sofa.webp";
const small = "https://cdn.example/landing-media/ws-1/sofa-390.webp";
const middle = "https://cdn.example/landing-media/ws-1/sofa-800.webp";

describe("مصغّر «شوفت قبل كده»", () => {
  it("بينزّل النسخة الصغيرة كـsrc، والباقي مرشّحين", () => {
    const sources = thumbSources({ image: original, image390: small, image800: middle });
    expect(sources.src).toBe(small);
    expect(sources.srcSet).toContain(`${small} 390w`);
    expect(sources.srcSet).toContain(`${middle} 800w`);
    // المقاس اللي المصغّر بيترسم بيه فعلًا — من غيره المتصفح بيختار الأصل.
    expect(sources.sizes).toBe("132px");
  });

  it("صف قديم مفيهوش النسخة الصغيرة بيرجع للأصل (مش صورة مكسورة)", () => {
    expect(thumbSources({ image: original }).src).toBe(original);
    expect(thumbSources({ image: original }).srcSet).toBeUndefined();
  });

  it("والقايمة المخزّنة بتحفظ النسختين، والصف القديم بيتقرا من غيرهم", () => {
    const stored = readRecent(
      JSON.stringify([
        { id: "p1", name: "كنبة", price: 900, currency: "EGP", image: original, image390: small, at: 1 },
        { id: "p2", name: "ترابيزة", price: 500, currency: "EGP", image: original, at: 2 },
      ]),
    );
    expect(stored[0]?.image390).toBe(small);
    expect(stored[1]?.image390).toBeUndefined();
  });
});
