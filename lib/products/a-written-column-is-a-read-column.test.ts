import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { ProductImage } from "../../components/store/product-image";
import { DEFAULT_THEME } from "../../lib/store/themes";

// النمط اللي اتكرر تلات مرات في يوم واحد: العمود بيتكتب ومش بيتقرا.
//   `image_390_url` — الرفع والحفظ بيكتبوه، والاستعلام ماكانش بيطلبه، والفورم بيبدأ null فبيمسحه.
//   `sku`          — الاستيراد بيخزّنه، وشاشة التعديل ماكانتش بتقراه فالحفظ بيمسحه.
//   `.has-more`    — السكربت كان قبل العنصر، فماكانش بيلاقيه.
// الحارس ده بيمسك النمط: كل حقل في الفورم لازم (أ) يتحفظ في القاعدة، (ب) يتقرا في استعلام المحرر،
// (ج) يظهر في HTML المترندر.

const form = readFileSync("app/products/product-form.tsx", "utf8");
const editor = readFileSync("app/products/[id]/page.tsx", "utf8");
const shelf = readFileSync("components/store/shelf.tsx", "utf8");
const bar = readFileSync("components/store/dept-bar.tsx", "utf8");

/** حقل في الفورم → العمود اللي بيتحفظ فيه. */
const FIELDS: Array<[payloadKey: string, column: string]> = [
  ["name", "name"],
  ["sku", "sku"],
  ["collection", "collection"],
  ["description", "description"],
  ["imageUrl", "image_url"],
  ["image800Url", "image_800_url"],
  ["image390Url", "image_390_url"],
];

describe("كل حقل بيتكتب بيتقرا كمان", () => {
  it("الفورم بيبعت الحقل، واستعلام المحرر بيجيب عموده", () => {
    for (const [key, column] of FIELDS) {
      expect(form, `${key} مش في الفورم`).toMatch(new RegExp(`\\b${key},`));
      expect(editor, `${column} مش في قراية المحرر`).toContain(column);
    }
  });

  it("والقيمة الابتدائية بتيجي من الصف مش null", () => {
    // الحفظ بيمسح أي حقل الفورم بدأه فاضي — ده اللي مسح sku والنسخة ٣٩٠.
    expect(form).toContain("setSku(product?.sku ?? \"\")");
    expect(form).toContain("setImage390Url(product?.image390Url ?? null)");
    expect(form).toContain("setImage800Url(product?.image800Url ?? null)");
    expect(editor).toContain("sku: row.sku ?? null");
    expect(editor).toContain("image390Url: row.image_390_url ?? null");
  });

  it("والنسخ بتظهر في HTML المترندر — مش في الكود بس", () => {
    const theme = DEFAULT_THEME;
    const html = renderToStaticMarkup(
      ProductImage({
        src: "https://x/a.webp",
        src390: "https://x/a-390.webp",
        src800: "https://x/a-800.webp",
        name: "منتج",
        theme,
      }) as never,
    );
    // React بيكتبها `srcSet` في الماركب، والمتصفح بيقراها بحالة الأحرف اللي هي.
    expect(html).toContain("a-390.webp");
    expect(html).toMatch(/srcset/i);
    expect(html).toContain("a-800.webp");
  });

  it("وسكربت الشريط بعد الشريط، مش قبله", () => {
    const barAt = bar.indexOf('className="st-deptbar-in"');
    const scriptAt = bar.indexOf("dangerouslySetInnerHTML");
    expect(barAt).toBeGreaterThan(-1);
    expect(scriptAt).toBeGreaterThan(barAt);
  });
});
