// مسح منتج مستخدم: السبب لازم يتقرا في المكان اللي التاجر بيبص فيه.
//
// الريبورد على الحي: الضغط على «أيوه، امسح» ولّد ٤ requests (عدّاد الأوردرات وحركات المخزون والتقييمات
// وأوامر الشراء) وبعدها مفيش ولا request خامس، ومفيش خطأ، والمودال اتقفل، والمنتج فضل مكانه. يعني
// `remove()` خرجت من فرع «مستخدم في N سجل» — والجملة كانت بتتكتب على الصفحة ورا المودال المقفول.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/products/[id]/page.tsx"), "utf8");

describe("مسح منتج مستخدم", () => {
  it("الرفض بيتقال جوه المودال، مش على الصفحة اللي وراه", () => {
    expect(page).toContain("body={removeNote ??");
    expect(page).toContain('confirmLabel={removeNote ? "تمام" : "أيوه، امسح"}');
  });

  it("المودال مابيقفلش قبل الحذف — الحذف هو اللي بيقفله", () => {
    expect(page).toContain("void remove();");
    expect(page).not.toContain("setConfirming(false);\n                void remove();");
  });

  it("كل أسباب الفشل بترجع للمودال", () => {
    expect(page).toContain("setRemoveNote(humanWriteError(write.error))");
    expect(page).toContain("setRemoveNote(humanError(caught))");
    expect(page).toContain("المنتج متمسحش — يا إما مش من حقك تمسحه");
  });

  it("زرار المسح مابيسكتش لو الصف مش متقرا", () => {
    expect(page).toContain("المنتج ماتقراش لسه — حدّث الصفحة وجرّب تمسحه تاني.");
  });
});
