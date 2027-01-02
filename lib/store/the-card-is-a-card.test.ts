// الحارس: كارت المنتج زي المرجع — صورة نضيفة، والزر تحت السعر مش فوقها.
//
// عيب تاني كان مستخبي في نفس المكان: الزر كان **جوه** اللينك (`<a><button>`)، والنقر على «ضيفه للسلة»
// كان بيودّي لصفحة المنتج بدل ما يضيف — عنصرين تفاعليين في عنصر واحد.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const shelf = readFileSync(join(root, "components/store/shelf.tsx"), "utf8");
const css = readFileSync(join(root, "components/store/header-client.tsx"), "utf8");

describe("كارت المنتج", () => {
  it("مفيش زر عايم على الصورة", () => {
    expect(shelf).not.toContain("st-tile-add");
    expect(shelf).toContain("st-tile-buy");
  });

  it("الزر برّه اللينك، مش جواه", () => {
    const linkEnd = shelf.indexOf("</Link>");
    // القاعدة بتذكر الاسم في CSS، فاللي بيتقاس هو عنصر الـJSX نفسه.
    const buy = shelf.indexOf('className="st-tile-buy"');
    expect(buy).toBeGreaterThan(linkEnd);
  });

  it("مقاسات الزر من المرجع: ٤١px · radius ٨ · ١٢.٥/٧٠٠", () => {
    expect(css).toContain("min-height:41px;height:41px");
    expect(css).toContain("border-radius:8px");
    expect(css).toContain("font-size:12.5px;font-weight:700");
  });

  it("العنوان سطرين كحد أقصى والسعر ١٩/٨٠٠", () => {
    expect(css).toContain("-webkit-line-clamp:2");
    // القاعدة اتدمجت مع خصائصها (محاذاة الأرقام واللون)، فالفحص على القيم نفسها مش على نص السطر.
    const price = /\.st-tile-price\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(price).toContain("font-size:19px");
    expect(price).toContain("font-weight:800");
  });
});
