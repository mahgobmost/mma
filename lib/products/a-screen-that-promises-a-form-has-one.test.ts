// الشاشة اللي بتوعد بعمل لازم يكون فيها العنصر اللي بيعمله.
//
// **العيب المقيس (٢ يناير، على الحي):** `/products/new` كان بيفتح كارت عنوانه «منتج جديد» ونصه «اكتب اسم
// المنتج وسعره، واحفظ» — **والفورم نفسه مش موجود**: صفر حقل اسم/سعر، صفر زرار حفظ. السبب: `<ProductForm>`
// كان جوّه `{row ? (…) : null}`، والمنتج الجديد مالوش صف، فالفورم ماكانش بيترسم أصلًا. تاجر بيدخل يضيف
// منتج فيلاقي عنوان ونص.
//
// الحارس بيمسك النوع ده: الفورم في شاشة المحرر لازم يكون **بره** شرط وجود الصف.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync("app/products/[id]/page.tsx", "utf8");

describe("شاشة المنتج", () => {
  it("«/products/new» بيعرض الفورم مش كارت فاضي", () => {
    // المسار بيفتح الفورم بنفسه…
    expect(source).toContain('if (id === "new")');
    expect(source).toContain("setFormOpen(true)");
    // …والفورم لازم يبقى خارج فرع «فيه صف»: أول `{row ? (` بيفتح بلوك، والفورم لازم ييجي بعده بقفله.
    const branch = source.indexOf("{row ? (");
    expect(branch).toBeGreaterThan(-1);
    const form = source.indexOf("<ProductForm");
    expect(form).toBeGreaterThan(branch);
    // علامة إن الفورم جوّه الفرع: نصّه بيقع قبل القفلة اللي بترجّع `null`.
    const branchEnd = source.indexOf(") : null}", form === -1 ? 0 : branch);
    // لو `form` جوّه الفرع، هتلاقي القفلة بعده. المطلوب العكس: القفلة بتاعة الفرع قبل الفورم.
    const closeAfterBranch = source.indexOf(") : null}", branch);
    expect(closeAfterBranch).toBeLessThan(form);
    // والفورم بيتبعت له `null` للمنتج الجديد — مش صف وهمي.
    expect(source).toContain("product={row ? asForm(row) : null}");
    // والقايمة الفاضية ماتكسرش الفورم.
    expect(source).toContain("collections={row?.collection ? [row.collection] : []}");
  });
});
