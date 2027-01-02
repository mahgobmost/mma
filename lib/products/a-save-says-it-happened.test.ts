import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// الحفظ في /products كان بيقفل الديالوج ويسيب التاجر مش عارف إذا نجح: البانر فوق الصفحة بيتقري لو إنت
// واقف فوقها، واللي بيحفظ من نص القايمة كان بيشوف الديالوج بيختفي وبس. التوست بيوصل مع الحركة نفسها.
//
// الحارس بيسأل عن المعنى: كل فعل بيغيّر حاجة (إنشاء · تعديل · مسح · رجوع) بيعمل توست.
const source = readFileSync(join(process.cwd(), "app/products/page.tsx"), "utf8");

describe("كل فعل في /products بيقول إنه اتنفذ", () => {
  it("الإنشاء والتعديل", () => {
    expect(source).toContain("setToast(created ?");
    expect(source).toContain("المنتج اتعدّل.");
  });

  it("المسح (الأرشفة) والرجوع", () => {
    expect(source).toContain("المنتج اتمسح من القايمة");
    expect(source).toContain("المنتج رجع للقايمة");
  });

  it("والتعديل السريع من الصف كمان — مش المودال بس", () => {
    // المسار التاني اللي بيحفظ (`call`) كان بيسيب البانر فوق الصفحة وبس.
    expect(source).toMatch(/const sentence = done\(body\.product\);\s*setNote\(sentence\);\s*setToast\(sentence\);/);
  });

  it("والتوست بيترسم فعلًا", () => {
    expect(source).toMatch(/\{toast \? <Toast message=\{toast\}/);
  });
});
