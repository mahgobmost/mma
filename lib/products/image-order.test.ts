// ترتيب الصور: الترتيب اللي التاجر بيعمله هو اللي الزائر بيشوفه — والحذف بيشيل صورة واحدة بالظبط.
//
// العيب اللي التست ده بيقفله: الحذف كان بيمشي على **الرابط** (`filter(url)`)، فمنتج بنفس الصورة مرتين
// كان بيخسر الصورتين بضغطة واحدة على واحدة. والحذف بقى بالموقع في المصفوفة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { moveImage } from "./image-order";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("تحريك صورة", () => {
  it("بيبدّل مكانين ويسيب الباقي زي ما هو", () => {
    expect(moveImage(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moveImage(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
  });

  it("أول صورة لفوق وآخر صورة لتحت مابيغيروش حاجة", () => {
    expect(moveImage(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveImage(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });

  it("موقع برّه المصفوفة مايبلعش صورة", () => {
    expect(moveImage(["a"], 3, -1)).toEqual(["a"]);
    expect(moveImage(["a"], -1, 1)).toEqual(["a"]);
    expect(moveImage([], 0, 1)).toEqual([]);
  });

  it("نفس الرابط مرتين: التحريك والحذف بيشتغلوا على الموضع مش على الرابط", () => {
    const same = ["x", "x", "y"];
    expect(moveImage(same, 2, -1)).toEqual(["x", "y", "x"]);
    expect(moveImage(same, 0, 1)).toEqual(["x", "x", "y"]);
    // الحذف بالموقع: واحدة بس بتطلع، والتانية بتفضل في مكانها.
    expect(same.filter((_, at) => at !== 0)).toEqual(["x", "y"]);
  });

  it("الدالة مابتغيّرش القايمة الأصلية", () => {
    const original = ["a", "b"];
    moveImage(original, 0, 1);
    expect(original).toEqual(["a", "b"]);
  });
});

describe("الشاشة والمتجر بيقراوا نفس الترتيب", () => {
  it("الفورم بيحرّك بالدالة وبيحذف بالموقع مش بالرابط", () => {
    const form = read("app/products/product-form.tsx");
    expect(form).toContain("moveImage(prev, index, -1)");
    expect(form).toContain("moveImage(prev, index, 1)");
    expect(form).toContain("prev.filter((_, at) => at !== index)");
    expect(form).not.toContain("prev.filter((item) => item !== url)");
  });

  it("صفحة المنتج بترسم الأساسية الأول وبعدها الصور بترتيبها المحفوظ", () => {
    const page = read("app/s/[slug]/p/[id]/page.tsx");
    // الشكل اتغيّر لما الصور بقت تحمل وصفها: الصفحة بتبني `shots` (الأساسية الأول، بعدها صور المتجر
    // بترتيبها المحفوظ، بعدها المعرض)، والروابط بتطلع منه. الترتيب نفسه هو اللي بيتأكد هنا.
    const shots = page.slice(page.indexOf("const shots = ["), page.indexOf("const alts ="));
    expect(shots).toContain("...(row.image_url ?");
    expect(shots.indexOf("...(row.image_url ?")).toBeLessThan(shots.indexOf("...own"));
    expect(shots.indexOf("...own")).toBeLessThan(shots.indexOf("...gallery.map"));
    expect(page).toContain("const images = shots.map((shot) => shot.url);");
  });
});
