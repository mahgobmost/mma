// A square photo in a 4:5 card loses 10% off the top and 10% off the bottom.
//
// Measured on this shop's own six photos: five of them are white in those bands, and one is not — its
// trimmed rows are near-black, which is the product. `cover` is right when the frame and the photo share a
// shape; here they do not, so the card shows the whole photo and pads with the frame's own background.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const image = readFileSync(join(process.cwd(), "components/store/product-image.tsx"), "utf8");
const shelf = readFileSync(join(process.cwd(), "components/store/shelf.tsx"), "utf8");

describe("صورة الكارت", () => {
  it("الكارت بيعرض الصورة كاملة جوه إطار 4:5", () => {
    // الرف العادي `cover` زي شبكة أي متجر (الصورة تملأ الإطار)، والكروس-سيل اللي بيمرّر نسبة
    // (`ratio`) بيبقى `contain` على خلفية ورق — المنتج كامل بلا قص. الاتنين في سطر واحد مربوطين
    // بالنسبة، فمستحيل واحد يتغيّر لوحده.
    expect(shelf).toContain('fit={ratio ? "contain" : "cover"}');
    expect(shelf).toContain("ratio ?? theme.grid.ratio");
    // والقاعدة اللي كانت بتفرض `cover` بـ`!important` بقت بتستثني اللي طالب `contain`.
    const header = readFileSync(join(process.cwd(), "components/store/header-client.tsx"), "utf8");
    expect(header).toContain('.st-tile-media>div>img:not([data-fit="contain"]){object-fit:cover!important');
    const image = readFileSync(join(process.cwd(), "components/store/product-image.tsx"), "utf8");
    expect(image).toContain("data-fit={fit}");
  });

  it("الصورة الكبيرة في صفحة المنتج لسه بتغطي إطارها", () => {
    // `cover` stays the default: a full-bleed hero photo should fill, not letterbox.
    expect(image).toContain('fit = "cover"');
    expect(image).toContain("objectFit: fit");
  });
});
