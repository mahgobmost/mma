// #17 — ورقة أوردرات مجمعة: ١٠ في الورقة، بنفس حقول البوليصة.
//
// القاعدة اللي الاختبار بيحرسها: عدد الأوردرات في الورقة **ثابت** (١٠)، وورقة زيادة مابتتطبعش فاضية،
// والحقول اللي على الورقة هي اللي المندوب بيقراها على الباب (نفس حقول البوليصة) — مش صفحة ويب مصغّرة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_PER_SHEET, printable, sheetLabel, sheetsOf } from "./print-sheet";

const root = process.cwd();
const page = readFileSync(join(root, "app/orders/print/page.tsx"), "utf8");
const orders = readFileSync(join(root, "app/orders/page.tsx"), "utf8");
const label = readFileSync(join(root, "app/orders/[id]/label/page.tsx"), "utf8");

describe("#17 ورقة الأوردرات المجمعة", () => {
  it("١٠ في الورقة", () => {
    expect(MAX_PER_SHEET).toBe(10);
    expect(sheetsOf(Array.from({ length: 10 }, (_, i) => i)).length).toBe(1);
    expect(sheetsOf(Array.from({ length: 11 }, (_, i) => i)).length).toBe(2);
    expect(sheetsOf(Array.from({ length: 25 }, (_, i) => i)).length).toBe(3);
  });

  it("كل ورقة ١٠ أو أقل، ومفيش ورقة فاضية", () => {
    const sheets = sheetsOf(Array.from({ length: 23 }, (_, i) => i));
    expect(sheets.map((sheet) => sheet.length)).toEqual([10, 10, 3]);
    expect(sheetsOf([]).length).toBe(0);
  });

  it("الترتيب محفوظ زي ما التاجر اختاره", () => {
    const ids = ["c", "a", "b"];
    expect(sheetsOf(ids).flat()).toEqual(["c", "a", "b"]);
  });

  it("رِجل الورقة بتقول رقمها", () => {
    expect(sheetLabel(0, 3)).toBe("ورقة 1 من 3");
    expect(sheetLabel(2, 3)).toBe("ورقة 3 من 3");
  });

  it("الأوردر اللي بلا اسم ولا تليفون مابيتطبعش", () => {
    expect(printable({ name: "سارة", phone: "" })).toBe(true);
    expect(printable({ name: "", phone: "0100" })).toBe(true);
    expect(printable({ name: "  ", phone: "" })).toBe(false);
  });

  it("الورقة فيها حقول البوليصة نفسها، وA4 بمقاس الطباعة", () => {
    // نفس الحقول اللي المندوب بيقراها على الباب: الرقم، الاسم، التليفون، العنوان، المطلوب.
    for (const field of ["order_no", "name", "phone", "governorate", "address", "total", "payment_status"]) {
      expect(label, `البوليصة فيها ${field}`).toContain(field);
      expect(page, `الورقة فيها ${field}`).toContain(field);
    }
    expect(page).toContain("size: A4");
    expect(page).toContain("grid-template-columns: 1fr 1fr");
    expect(page).toContain("break-after: page");
  });

  it("زرار الطباعة في شاشة الأوردرات بيفتح الورقة، مش بيطبع صفحة الويب", () => {
    expect(orders).toContain("/orders/print?ids=");
    const printFn = orders.slice(orders.indexOf("function printSelected"), orders.indexOf("function printSelected") + 600);
    expect(printFn).not.toContain("window.print()");
  });
});
