// لصق {"theme":"nope-theme"} كان بيرد «اتطبّق ثيم Prestige بتخصيصه» — اسم مش موجود بيتقبل في السكوت
// وبيتطبّق ثيم تاني. والقسم اسمه «من ملف» ومفيش رفع ملف خالص.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/themes/page.tsx"), "utf8");

describe("استيراد ثيم بالنص", () => {
  it("اسم مش موجود بيترفض وبقول الأسماء المتاحة", () => {
    expect(page).toContain("مفيش ثيم بالاسم");
    expect(page).toContain("الأسماء المتاحة");
  });

  it("والقسم بيقول إنه لصق، مش ملف", () => {
    expect(page).toContain("لصق ثيم (JSON)");
    expect(page).not.toContain("استيراد ثيم من ملف");
    expect(page).toContain("مفيش رفع ملف من هنا");
  });
});
