// فورم المرتجع: اسم واحد للفعل، وسطر واحد يبدأ بيه، والأوردر اللي اتختار يفضل معروف.
//
// التاجر اللي بيسجّل مرتجع بيمسك طرد في إيده: كل خطوة زيادة أو اسمين لنفس الزرار بتخليه يسيب الشاشة
// ويكمّل بالورقة. الفورم كان بيفتح بلا سطور (فالزرار مرفوض قبل ما يلمس حاجة)، وفيه اسمين لنفس الفعل
// («سجّل مرتجع» على الصفحة و«أكّد المرتجع» جوه)، والورقة اللي بيشيلها آخر سطر كانت بتقفل المودال.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const source = readFileSync(join(root, "app/returns/page.tsx"), "utf8");

describe("فورم المرتجع", () => {
  it("اسم واحد للفعل: الصفحة والزرار اللي جوه المودال بيقولوا نفس الحاجة", () => {
    expect(source).toContain("سجّل المرتجع");
    expect(source).not.toContain("أكّد المرتجع");
    // الزرّار اللي بيفتح والزرار اللي بيسجّل — الاتنين بنفس الاسم.
    const same = source.split("سجّل المرتجع").length - 1;
    expect(same).toBeGreaterThanOrEqual(2);
  });

  it("الفورم بيفتح بسطر واحد فاضي — مش بلا سطور", () => {
    expect(source).toContain("setLines((current) => (current.length ? current : [emptyLine()]))");
    // والسطر الفاضي شكله في مكان واحد: الفتح، والاختيار من أوردر فاضي، و«زوّد صنف».
    expect(source).toContain("const emptyLine = () =>");
    expect(source).toContain("[...current, emptyLine()]");
    expect(source).toContain("[emptyLine()]");
  });

  it("آخر سطر مابيتشالش — الزرار معطّل ومعه سبب", () => {
    // الزرار بيتقفل لما يبقى فيه سطر واحد. باتش المشاهد زوّد شرط الدور على نفس الزرار، فالتأكيد على
    // المعنى: `lines.length === 1` جوه شرط التعطيل، مع أي شرط تاني (readOnly).
    expect(source).toMatch(/disabled=\{[^}]*lines\.length === 1[^}]*\}/);
    expect(source).toContain("سطر واحد على الأقل — زوّد صنف قبل ما تشيل");
  });

  it("الأوردر المختار ظاهر برقمه واسم عميله ومبلغه، مش بس «غيّر الأوردر»", () => {
    expect(source).toContain("✓ متختار");
    expect(source).toContain("أوردر #${picked.order_no}");
    expect(source).toContain('picked.name || "من غير اسم"');
    expect(source).toContain("egp(roundMoney(picked.total))");
  });
});
