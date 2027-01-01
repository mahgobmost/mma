// الحارس: مفيش لينك مرسوم فوق سطر.
//
// اتقاس على الحي (١٤٤٠): لينك «كمّل تسوق» x=911 · y=266 · 77×19، والفقرة x=36 · w=1353 · y=265 · h=22 —
// bounding boxes بتتقاطع، والكلمة الحمرا بتقع فوق نص السطر. السبب: اللينك كان inline في آخر فقرة
// واخدة عرض العمود كله.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("ترويسة صفحات المتجر", () => {
  it("لينك «كمّل تسوق» سطر لوحده، مش جوه الفقرة", () => {
    const cart = read("app/s/[slug]/cart/page.tsx");
    // المقارنة بالفهارس: الفقرة اللي فيها الجملة بتتقفل **قبل** ما اللينك يبدأ، فمهما اتغيّر النص
    // حواليهم الترتيب هو اللي بيتقاس.
    const sentence = cart.indexOf("راجع اللي في السلة");
    const paragraphEnd = cart.indexOf("</p>", sentence);
    const linkStart = cart.indexOf("<Link", sentence);
    expect(sentence).toBeGreaterThan(-1);
    expect(paragraphEnd).toBeGreaterThan(-1);
    expect(linkStart).toBeGreaterThan(-1);
    expect(paragraphEnd).toBeLessThan(linkStart);
    expect(cart).toContain('display: "inline-flex", alignItems: "center", minHeight: 44');
  });

  it("صفحات تانية بنفس الترويسة مافهاش لينك جوه الفقرة", () => {
    for (const path of ["app/s/[slug]/thanks/[id]/page.tsx", "app/s/[slug]/search/page.tsx"]) {
      const source = read(path);
      const paragraphs = source.match(/<p[^>]*>[\s\S]*?<\/p>/g) ?? [];
      const withLink = paragraphs.filter((block) => block.includes("<Link"));
      expect(withLink, path).toEqual([]);
    }
  });

  it("الفقرة محدودة العرض فمش بتتمدّد على العمود كله", () => {
    expect(read("app/s/[slug]/cart/page.tsx")).toContain('maxWidth: "70ch"');
  });
});
