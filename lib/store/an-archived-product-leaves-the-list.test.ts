// «أرشفة» and «وقّفيه» were the same write.
//
// Archiving set `active = false` and nothing else, so the product stayed in the catalogue, the merchant's
// list kept it, and the two buttons did the same thing under two names. There was no way to get a product
// out of the list and no way to bring one back. `deleted_at` is the column that says «out of the
// catalogue», and the list is where it is read.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/products/save/route.ts"), "utf8");
const page = readFileSync(join(process.cwd(), "app/products/page.tsx"), "utf8");

describe("المنتج المؤرشف بيخرج من القايمة ويرجع منها", () => {
  it("الأرشفة بتكتب deleted_at، مش active لوحده", () => {
    expect(route).toContain("update({ active: false, deleted_at: new Date().toISOString() })");
    // والقراءة بعد الكتابة بتتأكد من العمود اللي بيمشي القايمة.
    expect(route).toContain("if (!row.deleted_at) return fail(409");
  });

  it("فيه استرجاع، وبيرجّع المنتج موقوف مش ظاهر", () => {
    expect(route).toContain('body.action === "restore"');
    expect(route).toContain("update({ deleted_at: null })");
    expect(route).toContain("لسه موقوف");
  });

  it("القايمة ليها فلتر «المؤرشف» وهو الوحيد اللي بيقرا المؤرشف", () => {
    expect(page).toContain('{ value: "archived", label: "المؤرشف" }');
    expect(page).toContain('status === "archived" ? request.not("deleted_at", "is", null) : request.is("deleted_at", null)');
  });

  it("صف مؤرشف مالوش غير «رجّعه» — مفيش تشغيل ولا أرشفة على حاجة مش في القايمة", () => {
    expect(page).toContain("{product.deleted_at ? (");
    expect(page).toContain("void restore(product)");
    // الصف المؤرشف مالوش غير «رجّعه» (الحالة بتحدد الإجراء)، والمشاهد مايشوفش إجراء كتابة خالص —
    // الإخفاء مش التعطيل: زرار مقفول بيوعد بفعل، والصلاحية بتتقال في بانر ظاهر.
    expect(page).toContain("{product.deleted_at || roleLoading || !canManage ? null : (");
    expect(page).toContain("roleWhy");
  });

  it("شاشة التأكيد بتقول الفلتر الصح", () => {
    expect(page).toContain("تلاقيه في فلتر «المؤرشف»");
    expect(page).not.toContain("تلاقيه في فلتر «موقوف»");
  });
});

describe("التاجر بيفرّق بين «موقوف» و«مؤرشف»", () => {
  it("الفرق مكتوب تحت القايمة، مش سايب للتخمين", () => {
    expect(page).toContain("«موقوف»</strong> مش ظاهر في المتجر ولسه في القايمة");
    expect(page).toContain("«مؤرشف»</strong> خرج من القايمة كمان");
  });
});
