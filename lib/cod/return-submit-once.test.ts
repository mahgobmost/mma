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
    expect(page).toContain("loading={saving} disabled={Boolean(blocked)}");
  });

  it("زرار المودال مختلف بوضوح عن زرار الصفحة", () => {
    expect(page).toContain("أكّد المرتجع");
    // The page's own button keeps its name; the modal's no longer differs by one letter.
    const modal = page.slice(page.indexOf("أكّد المرتجع") - 200, page.indexOf("أكّد المرتجع") + 40);
    expect(modal).not.toContain("سجّل المرتجع");
  });
});
