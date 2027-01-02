// الطلب والبانل سؤال واحد، وسعر العميل هو سعر اللي بيشتريه.
//
// البانل كان بيسأل عن الخيار تاني بعد ما العميل اختاره فوق، وبيعرض سعر المنتج الأساسي (199) وأقل خيار
// بـ220 — رقم غلط قبل الشراء. وشريط «شوفت قبل كده» كان بيكتب العملة بكودها («350 EGP») في شاشة كلها
// «ج.م». و«/products/new» كان بيتقرا كأنه معرّف منتج، فبيقول «الرابط فيه معرّف مش صح» بدل فورم فاضي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lowestVariantPrice } from "@/components/store/variant-pick";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("اختيار الخيار", () => {
  it("الصفحة والبانل بيقروا نفس الاختيار", () => {
    const add = read("components/store/add-to-cart.tsx");
    const buy = read("app/s/[slug]/p/[id]/buy-form.tsx");
    expect(add).toContain("usePickedVariant(productId)");
    expect(buy).toContain("usePickedVariant(productId)");
    expect(add).toContain("pickVariant(productId, variant.id)");
    expect(buy).toContain("pickVariant(productId, variant.id)");
  });

  it("قبل ما يختار، البانل بيعرض أقل سعر خيار مش سعر المنتج الأساسي", () => {
    expect(read("app/s/[slug]/p/[id]/buy-form.tsx")).toContain("lowestVariantPrice(variants) ?? price");
    expect(lowestVariantPrice([{ price: 220 }, { price: 199 }, { price: null }])).toBe(199);
    expect(lowestVariantPrice([{ price: 220 }, { price: 250 }])).toBe(220);
    expect(lowestVariantPrice([{ price: null }])).toBeNull();
  });
});

describe("نصوص الشاشة", () => {
  it("«شوفت قبل كده» بيكتب العملة زي باقي الشاشة، مش كودها", () => {
    const recent = read("components/store/recently-viewed.tsx");
    // السعر بيتكتب بعملة العرض اللي الصفحة بتبعتها (كود + سعر صرف)، والكود المخزّن في المتصفح بديل.
    expect(recent).toContain("egp(row.price, displayMoney ?? row.currency)");
    expect(recent).not.toContain("${row.currency}");
  });

  it("فورم التقييم: عناوين عربية، والحقل المطلوب معاه علامة قبل الإرسال", () => {
    const form = read("components/store/review-form.tsx");
    expect(form).not.toContain("رقم Order");
    expect(form).not.toContain("Phone اللي طلبت بيه");
    expect(form).not.toContain("اكتب رقم Order");
    expect(form).toContain("رقم الأوردر");
    expect(form).toContain("الموبايل اللي طلبت بيه");
    expect(form.split("<REQUIRED />").length - 1).toBeGreaterThanOrEqual(3);
    expect(form).toContain('aria-required="true"');
  });
});

describe("منتج جديد", () => {
  it("«/products/new» بيفتح فورم فاضي، مش رسالة معرّف غلط", () => {
    const page = read("app/products/[id]/page.tsx");
    expect(page).toContain('if (id === "new")');
    expect(page).toContain('title="منتج جديد"');
    expect(page).toContain("product={row ? asForm(row) : null}");
  });

  it("زرار المسح مابيسكتش لو الصف مش متقرا", () => {
    const page = read("app/products/[id]/page.tsx");
    expect(page).toContain("المنتج ماتقراش لسه — حدّث الصفحة وجرّب تمسحه تاني.");
  });
});
