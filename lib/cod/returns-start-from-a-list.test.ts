// «مفيش طريقة تعمل مرتجع خالص».
//
// خانة الأوردر كانت بتدور على رقم تليفون أو رقم أوردر، والبحث مابيبدأش غير بعد ٣ حروف: «#1» و«1»
// بيرجعوا فاضي، والتاجر اللي ماسك الشحنة ومش حافظ رقم العميل ماعندوش طريق. الشاشة بقيت بتعرض آخر
// أوردرات المتجر قبل أي كتابة، ودوسة واحدة بتفتح المرتجع على الأوردر — والسطور بتتجاب من
// `landing_order_items` (أوردر السلة مابيحملش product_id في صفه).
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const page = readFileSync("app/returns/page.tsx", "utf8");

describe("بداية المرتجع", () => {
  it("فيه قايمة بآخر أوردرات المتجر قبل أي كتابة", () => {
    expect(page).toMatch(/const \[recent, setRecent\]/);
    // نفس القايمة، ومعاها استبعاد المؤرشف — أوردر متأرشف مابيرجعش للشغل من قايمة اختيار.
    expect(page).toMatch(/from\("landing_orders"\)[\s\S]{0,400}eq\("workspace_id", workspaceId\)[\s\S]{0,400}is\("archived_at", null\)[\s\S]{0,400}limit\(10\)/);
    expect(page).toMatch(/آخر أوردرات المتجر/);
  });

  it("والدوسة على أوردر بتفتح المرتجع عليه", () => {
    expect(page).toMatch(/async function pickOrder\(hit: OrderHit\)/);
    expect(page).toMatch(/onClick=\{\(\) => void pickOrder\(row\)\}/);
  });

  it("وسطور الأوردر بتتجاب من جدول سطوره", () => {
    expect(page).toMatch(/from\("landing_order_items"\)[\s\S]{0,120}eq\("order_id", hit\.id\)/);
  });

  it("ونفس المسار للبحث والقايمة", () => {
    expect(page).toMatch(/onClick=\{\(\) => void pickOrder\(hit\)\}/);
  });
});
