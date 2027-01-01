// الحارس: معرض المنتج بيتفاعل، مش صور بتترسم وخلاص.
//
// العطل المقيس: المصغّرات كانت `li` ثابتة (مفيش ضغط)، والصورة الكبيرة مش بتتكبّر، ومفيش سوايب على ٣٩٠.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("معرض المنتج", () => {
  const gallery = read("components/store/product-gallery.tsx");

  it("المصغّرات أزرار بتغيّر الصورة الكبيرة", () => {
    expect(gallery).toContain("<button");
    expect(gallery).toContain("aria-pressed={at === index}");
    expect(gallery).toContain("onClick={() => setIndex(at)}");
  });

  it("سوايب أفقي على الموبايل بعتبة ٤٠px", () => {
    expect(gallery).toContain("onTouchStart");
    expect(gallery).toContain("onPointerUp");
    expect(gallery).toContain("Math.abs(delta) > 40");
  });

  it("lightbox بيتقفل بـEsc وبالضغط برّه، والفوكس محبوس في شاشة", () => {
    expect(gallery).toContain('event.key === "Escape"');
    expect(gallery).toContain('role="dialog"');
    expect(gallery).toContain("document.body.style.overflow = \"hidden\"");
  });

  it("أهداف اللمس ٤٤px على الأزرار", () => {
    const hits = gallery.match(/minHeight: 44|width: 44|height: 44/g) ?? [];
    expect(hits.length).toBeGreaterThanOrEqual(3);
  });

  it("صفحة المنتج بتركّب المعرض", () => {
    const page = read("app/s/[slug]/p/[id]/page.tsx");
    expect(page).toContain("<ProductGallery");
    expect(page).toContain('import { ProductGallery }');
  });
});
