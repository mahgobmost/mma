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
    expect(shelf).toContain('fit="contain"');
    // الإطار الافتراضي هو نسبة شبكة الثيم — والرف بيمرّر نسبة تانية لما يحتاجها (الكروس-سيل مربع
    // 1:1 على خلفية ورق، بصورة كاملة مش مقصوصة). الحارس بيسأل عن الافتراضي، مش عن نص السطر.
    expect(shelf).toContain("ratio ?? theme.grid.ratio");
    expect(shelf).toContain('fit="contain"');
  });

  it("الصورة الكبيرة في صفحة المنتج لسه بتغطي إطارها", () => {
    // `cover` stays the default: a full-bleed hero photo should fill, not letterbox.
    expect(image).toContain('fit = "cover"');
    expect(image).toContain("objectFit: fit");
  });
});
