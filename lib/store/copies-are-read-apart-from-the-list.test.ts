// النسختين بيتجيبوا في قراية منفصلة، وفشلها بيعدّ مش بيتخفي.
//
// العيب (Muse ٢): `image_800_url,image_390_url` كانوا في استعلام القايمة نفسه، فتأخر سكيمة (عمود لسه
// ماطلعش) بيسقّط القايمة كلها — عيب صور بيقفل المتجر. والـfallback القديم كان بيسيب القراية تشتغل بس
// **بصمت**: الأصل الكبير في كل كارت ومحدش بيعرف. الدالة دي بتفصل القراية وبتعدّ الناقص.
import { describe, expect, it } from "vitest";
import { mergeCopies } from "./image-copies";

const rows = [
  { id: "p1", name: "كنبة" },
  { id: "p2", name: "ترابيزة" },
  { id: "p3", name: "كرسي" },
];

describe("دمج النسختين", () => {
  it("الصفوف اللي ليها نسخ بتاخدها", () => {
    const { rows: merged, missing } = mergeCopies(rows, [
      { id: "p1", image_390_url: "a-390.webp", image_800_url: "a-800.webp" },
      { id: "p2", image_390_url: "b-390.webp", image_800_url: null },
    ]);
    expect(merged[0]?.image_390_url).toBe("a-390.webp");
    expect(merged[1]?.image_800_url).toBeNull();
    // p3 مالوش صف في الإثراء = ناقص، وبيتعدّ.
    expect(missing).toBe(1);
  });

  it("فشل الإثراء = القايمة شغالة والناقص معروف", () => {
    const { rows: merged, missing } = mergeCopies(rows, null);
    expect(merged).toHaveLength(3);
    expect(merged[0]?.image_390_url).toBeUndefined();
    // كلهم ناقصين، والعدد بيقول كده — مش صفر ومش مخفي.
    expect(missing).toBe(3);
  });

  it("صف مالوش نسخة في الإثراء بيفضل بلا نسخة (الكارت بيرجع للأصل)", () => {
    const { rows: merged } = mergeCopies(rows, [{ id: "p1", image_390_url: null, image_800_url: null }]);
    expect(merged[0]?.image_390_url).toBeNull();
  });
});
