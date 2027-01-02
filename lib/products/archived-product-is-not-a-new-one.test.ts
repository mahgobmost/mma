// منتج التاجر اللي أرشف مش منتج جديد.
//
// الفهرس الفريد في القاعدة (`store_products_workspace_sku_idx`) بيشوف الصفوف المؤرشفة، فإعادة استيراد
// ملف فيه نفس الكود كانت بترفض الدفعة كلها بخطأ قاعدة مش مفهوم — أو بتدخل نسخة تانية من منتج التاجر
// قافله. الحارس ده بيثبت إن الصف بيتقاله السبب الحقيقي: «استرجعه من الأرشيف».
import { describe, expect, it } from "vitest";
import { validateImportRows } from "./csv-import";

const row = (over: Record<string, unknown>) => ({ line: 2, name: "شامبو", price: "120", ...over }) as never;

describe("استيراد على منتج مؤرشف", () => {
  it("الكود على منتج مؤرشف: رسالة استرجاع، مش «مستخدم بالفعل»", () => {
    const { accepted, problems } = validateImportRows([row({ sku: "SKU-1" })], { archivedSkus: ["SKU-1"] });
    expect(accepted).toHaveLength(0);
    expect(problems.map((p) => p.column)).toContain("الأرشيف");
    expect(problems[0]?.message).toContain("استرجعه من الأرشيف");
  });

  it("والاسم المؤرشف كمان", () => {
    const { accepted, problems } = validateImportRows([row({})], { archived: ["شامبو"] });
    expect(accepted).toHaveLength(0);
    expect(problems.some((p) => p.column === "الأرشيف")).toBe(true);
  });

  it("والمنتج الشغّال لسه «موجود بالفعل»، مش «مؤرشف»", () => {
    const { problems } = validateImportRows([row({ sku: "SKU-1" })], { existingSkus: ["SKU-1"] });
    expect(problems.some((p) => p.column === "الأرشيف")).toBe(false);
    expect(problems[0]?.message).toContain("مستخدم بالفعل");
  });

  it("ومفيش تعارض = الصف بيدخل", () => {
    const { accepted } = validateImportRows([row({ sku: "SKU-9" })], { existingSkus: ["SKU-1"], archivedSkus: ["SKU-2"] });
    expect(accepted).toHaveLength(1);
  });
});
