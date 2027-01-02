// شاشة حركة المخزون: كل حركة بتقول من أنهي منتج، وبسببها، وبأي تاريخ — والعدد مش رقم مكتوب في الكود.
//
// العيب اللي التست ده بيقفله: الصف كان بيقول «‑٣» و«بيع» وبس. مفيش اسم منتج، ومفيش فلتر، و«آخر ٦٠»
// رقم ثابت كان بيتقري كأنه كل التاريخ — فحركة قديمة مش ظاهرة معناها إن الرقم الحالي مالوش تفسير.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { movementReason } from "@/lib/inventory/reasons";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("شاشة الحركات", () => {
  it("الصف بيقرا منتجه وخياره، مش رقم لوحده", () => {
    const page = read("app/inventory/page.tsx");
    expect(page).toContain('select("id,product_id,variant_id,delta,reason,created_at")');
    expect(page).toContain("productName.get(move.product_id)");
    expect(page).toContain("variantLabel.get(move.variant_id)");
  });

  it("الفلتر بالمنتج بيتنفذ في الاستعلام مش في المتصفح", () => {
    const page = read("app/inventory/page.tsx");
    expect(page).toContain('movesQuery.eq("product_id", moveFilter)');
    expect(page).toContain("}, [moveFilter, moveLimit]);");
  });

  it("العدد بيتزيد بزرار، مش رقم ثابت في الكود", () => {
    const page = read("app/inventory/page.tsx");
    expect(page).toContain(".limit(moveLimit)");
    expect(page).not.toContain('.limit(60)');
  });
});

describe("سبب الحركة", () => {
  it("الأسباب الثلاثة اللي البند بيسميها ليها كلمة عربية", () => {
    expect(movementReason("sale")).toBe("بيع");
    expect(movementReason("return")).toBe("مرتجع");
    expect(movementReason("adjustment")).toBe("جرد/تعديل");
  });

  it("كود مش معروف مايتطبعش للإنجليزي في صف عربي", () => {
    expect(movementReason("weird_code")).toBe("حركة مخزون");
    expect(movementReason(null)).toBe("حركة مخزون");
  });
});

describe("الحركة والرقم بيتكتبوا مع بعض", () => {
  it("التعديل بيمشي على دالة القاعدة اللي بتكتب الحركة في نفس العملية", () => {
    const route = read("app/api/inventory/adjust/route.ts");
    expect(route).toContain("stock_adjust");
    // مفيش `update` على المخزون من الراوت: الكتابة المباشرة كانت بتسيب الرقم يتحرك من غير حركة.
    expect(route).not.toMatch(/\.update\(\s*\{\s*stock/);
  });
});
