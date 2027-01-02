// نسخة ٨٠٠px: بتترفع مع الصورة، وبتتحفظ معاها، وبتتشال معاها — ومصدرها واحد.
//
// العطل اللي الملف ده بيمنعه: `image_800_url` موجود والهيرو بيقراه في `srcset`، ومفيش حاجة بتكتبه.
// يعني كل صورة منتج بتتخزن بحجمها الكبير، والهيرو على الموبايل بينزّل ١٦٠٠px — عمود بقارئ ومفيش كاتب.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { smallCopyNeeded } from "./encode-image";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const upload = read("lib/store/upload-photo.ts");
const form = read("app/products/product-form.tsx");
const save = read("app/api/products/save/route.ts");
const page = read("app/products/[id]/page.tsx");

describe("نسخة ٨٠٠px ليها كاتب", () => {
  it("الرفع بيبعت الملف الصغير مع الأصل، وبيقرا رابطه", () => {
    expect(upload).toContain('form.append("file800"');
    expect(upload).toContain("url800");
  });

  it("الفورم بيبعت الرابط الصغير مع الحفظ، وبيشيله لما الصورة تتشال", () => {
    expect(form).toContain("image800Url,");
    expect(form).toContain("setImage800Url(null)");
    expect(form).toContain("setImage800Url(photo.url800)");
  });

  it("الحفظ بيكتب العمود، ولو ماتكتبش التاجر بيقراها بدل ما يفتكرها اتحفظت", () => {
    expect(save).toContain("image_800_url: smallCopy");
    expect(save).toContain("imageNote");
    // الحفظ الأساسي مايفشلش عشان صورة مصغّرة — الرسالة في الرد، مش `fail(`.
    const writer = save.slice(save.indexOf("async function writeSmallCopy"), save.indexOf("function dbFail"));
    expect(writer).not.toContain("fail(");
  });

  it("صفحة المنتج بتقرا العمود الواسع وبترجع للضيقة لو لسه مش متطبق", () => {
    expect(page).toContain("image_800_url");
    expect(page).toContain("WIDE_FIELDS");
    expect(page).toContain("select(FIELDS)");
  });

  it("مفيش نسخة مصغّرة لصورة أصلاً أصغر من ٨٠٠", () => {
    expect(smallCopyNeeded(1600)).toBe(true);
    expect(smallCopyNeeded(801)).toBe(true);
    expect(smallCopyNeeded(800)).toBe(false);
    expect(smallCopyNeeded(640)).toBe(false);
    expect(smallCopyNeeded(null)).toBe(false);
  });
});
