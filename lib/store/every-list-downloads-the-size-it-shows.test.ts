// كل قايمة منتجات بتنزّل الصورة اللي بتعرضها.
//
// العيب المقيس (اتكرر ٤ مرات): `image_390_url` و`image_800_url` بيتولّدوا ويتخزّنوا، والقايمة بتقرا
// `image_url` الأصل بس — فالمتصفح بينزّل صورة ١٦٠٠ بكسل في مربع ٣٩٠. أول مرة اتصلحت في الشريط والكروت،
// وفضلت في collection وproducts وsearch و«صفقة اليوم» لأن كل واحد فيهم بيقرا بنفسه.
//
// الحارس على المعنى مش على نص: أي `<ProductImage` في واجهة المتجر لازم ياخد النسختين، وأي قراية
// `store_products` بتطلب `image_url` لازم تطلب النسختين معاه. لو حد ضاف قايمة خامسة، الحارس بيشوفها.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["app/s", "components/store"];

/** قراية عايزة الأصل الكبير بنص، وسببها مكتوب. مش استثناء للكسل. */
const ORIGINAL_ONLY: Record<string, string> = {
  // صورة المشاركة (OG/تويتر): معاينة الرابط في واتساب وفيسبوك لازم تكون الأصل الكبير، مش نسخة ٣٩٠.
  "app/s/[slug]/p/[id]/page.tsx: name,image_url": "صورة المشاركة في معاينة الرابط — محتاجة الأصل الكبير.",
};

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name) && !name.includes(".test.")) out.push(full);
  }
  return out;
}

const files = ROOTS.flatMap((root) => walk(root)).map((path) => ({ path, text: readFileSync(path, "utf8") }));

/** كل عنصر `<ProductImage … />` في الملف، كنصه الكامل. */
function imageElements(text: string): string[] {
  return text.match(/<ProductImage[\s\S]*?\/>/g) ?? [];
}

describe("قوايم المتجر بتنزّل الحجم اللي بتعرضه", () => {
  it("كل `<ProductImage` في المتجر بياخد النسختين", () => {
    const missing: string[] = [];
    for (const file of files) {
      for (const element of imageElements(file.text)) {
        if (!element.includes("src390=") || !element.includes("src800=")) {
          missing.push(`${file.path}: ${element.replace(/\s+/g, " ").slice(0, 90)}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("وكل قراية بترسم صورة بتطلب النسختين", () => {
    // القراية اللي بتطلب `collection` بس (أسماء المجموعات) مش بتعرض صورة، فمش داخلة في الشرط.
    const bad: string[] = [];
    for (const file of files) {
      if (imageElements(file.text).length === 0) continue;
      for (const match of file.text.matchAll(/\.select\(\s*"([^"]*image_url[^"]*)"/g)) {
        const columns = match[1] ?? "";
        const key = `${file.path}: ${columns}`;
        if (ORIGINAL_ONLY[key]) continue;
        if (!columns.includes("image_390_url") || !columns.includes("image_800_url")) bad.push(key);
      }
    }
    expect(bad).toEqual([]);
  });

  it("والحارس شايف القوايم الأربعة (مش ملف واحد بالصدفة)", () => {
    const withImages = files.filter((file) => imageElements(file.text).length > 0).map((file) => file.path);
    for (const expected of [
      "components/store/shelf.tsx",
      "components/store/deal-of-day.tsx",
      "app/s/[slug]/collection/[name]/page.tsx",
      "app/s/[slug]/products/page.tsx",
      "app/s/[slug]/search/page.tsx",
    ]) {
      expect(withImages).toContain(expected);
    }
  });
});
