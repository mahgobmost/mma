// المودال بيترسم على `document.body`، والدرج المقفول مابيشفش الضغطات.
//
// الحادثة: زرار «امسح» في `/plugins` كان بيضغط ومفيش حاجة بتحصل. الاتصال كان سليم — `Confirm` بيتفتح
// و`setPending` بيشتغل — بس المودال كان بيترسم جوه الشجرة اللي تحته، فقريب ليه `overflow` أو `transform`
// بيقصّه أو `z-index` بيغطّيه. والدرج (drawer) المقفول كان قاعد بـ`z-index: 60` على الصفحة كلها،
// فبيشفط أول ضغطة قبل ما توصل لأي حاجة تحته. الاختبار ده بيمنع الرجوع للتلاتة.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const kit = readFileSync("components/ui/kit.tsx", "utf8");
const shell = readFileSync("components/shell.tsx", "utf8");

describe("المودال", () => {
  it("بيترسم على document.body، مش جوه الشجرة اللي حواليه", () => {
    expect(kit).toMatch(/createPortal\(/);
    expect(kit).toMatch(/createPortal\([^)]*document\.body/);
    // ومابيرسمش قبل ما الصفحة تتركّب — `document` مش موجود على السيرفر
    expect(kit).toMatch(/mounted/);
  });

  it("مابيرجّعش شجرة المودال وهي مقفولة", () => {
    expect(kit).toMatch(/if \(!open[^)]*\) return null/);
  });
});

describe("الدرج", () => {
  it("وهو مقفول مابيشفش الضغطات ولا بيفضل فوق الصفحة", () => {
    // `pointerEvents: none` لوحدها مش كفاية: عنصر شفاف بـ`z-index` عالي بيقفل المسار بالكامل
    expect(shell).toMatch(/pointerEvents:\s*open \? "auto" : "none"/);
    expect(shell).toMatch(/visibility:\s*open \? "visible" : "hidden"/);
  });
});
