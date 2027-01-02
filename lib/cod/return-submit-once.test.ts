// زرار المرتجع: ضغطة واحدة = طلب واحد، والزرارين مش بنفس الاسم.
//
// «سجّل المرتجع» بعت POST مرتين بنفس الطلب. السيرفر منع التكرار فالصف واحد، بس الطلب المكرر موجود — وطلب
// مكرر على عملية بترجّع مخزون هو الحاجة اللي مش المفروض تتولد أصلًا.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/returns/page.tsx"), "utf8");
const submit = page.slice(page.indexOf("async function submit()"));

describe("تسجيل المرتجع", () => {
  it("جارد قبل أول await، والزرار بيتقفل", () => {
    expect(submit).toContain("if (saving) return;");
    expect(submit.indexOf("if (saving) return;")).toBeLessThan(submit.indexOf("await"));
    // الزرار بيتقفل وهو بيحفظ وكمان لما الرقم محظور. باتش المشاهد زوّد `readOnly` على نفس الشرط
    // (المشاهد مايشوفش زرار كتابة)، فالتأكيد بقى على المعنى: `saving` + `blocked` في نفس الزرار.
    expect(page).toMatch(/loading=\{saving\} disabled=\{(readOnly \|\| )?Boolean\(blocked\)\}/);
  });

  // The name was the fault: «سجّل مرتجع» on the page and «أكّد المرتجع» inside were two names for one
  // action, and a merchant who read the first went looking for it on the second. One verb, one noun, and
  // the old name is gone rather than kept beside the new one.
  it("اسم واحد للفعل: الصفحة والمودال بيقولوا «سجّل المرتجع»", () => {
    expect(page).not.toContain("أكّد المرتجع");
    expect(page.split("سجّل المرتجع").length - 1).toBeGreaterThanOrEqual(2);
  });
});
