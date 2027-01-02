// زرار الهيرو «اشتري دلوقتي» كان `href="#products"` ومفيش عنصر `id="products"` في الصفحة: الضغط
// بيحط `#products` في العنوان و`scrollY` بيفضل صفر — الزرار الرئيسي في أول شاشة مش بيعمل حاجة.
//
// الحارس: كل قفزة داخلية (`href="#x"`) في مكوّنات المتجر لازم يكون لها عنصر بنفس الـid في صفحة
// الرئيسية (أو في المكوّن اللي بيرسمه).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("كل قفزة داخلية بتوصل لحاجة", () => {
  it("الهيرو والكولاج بيقفزوا لـproducts، والصفحة فيها عنصر بالـid ده", () => {
    const hero = read("components/store/hero.tsx");
    const page = read("app/s/[slug]/page.tsx");
    const shelf = read("components/store/shelf.tsx");
    const anchors = [...hero.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
    expect(anchors.length).toBeGreaterThan(0);
    const ids = new Set([
      ...[...page.matchAll(/id="([^"]+)"/g)].map((match) => match[1]),
      ...[...page.matchAll(/id=\{[^}]*"([^"]+)"[^}]*\}/g)].map((match) => match[1]),
      ...[...shelf.matchAll(/id="([^"]+)"/g)].map((match) => match[1]),
    ]);
    for (const anchor of anchors) {
      expect(ids.has(anchor), `مفيش عنصر id="${anchor}" للقفزة #${anchor}`).toBe(true);
    }
  });
});
