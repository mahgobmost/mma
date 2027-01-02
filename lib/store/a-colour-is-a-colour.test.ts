// الحارس: لون الخيار اللي التاجر كتبه بس، مش لون مستنتج من الاسم.
//
// المرجع بيرسم دائرة اللون في اختيار المقاس/اللون. الحبة النصية كانت بتخلّي العميل يقرا «أسود» ويشتري
// على كلام، واللون الغلط أسوأ من مفيش لون: العميل بياخد حاجة بلون مش اللي شافها. فالقاعدة: هيكس ٦ خانات
// بيتحفظ زي ما هو، وأي حاجة تانية = مفيش لون (null)، والاديتور بيرفض الغلط بالاسم قبل أي كتابة.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { isVariantColor, parseVariantColor } from "./variant-color";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("هيكس اللون", () => {
  it("٦ خانات بيعدّي زي ما هو، و٣ خانات بيتحوّل لـ٦", () => {
    expect(parseVariantColor("#c0392b")).toBe("#c0392b");
    expect(parseVariantColor("  #C0392B ")).toBe("#c0392b");
    expect(parseVariantColor("#abc")).toBe("#aabbcc");
  });

  it("أي شكل تاني = مفيش لون، مش لون مخترع", () => {
    for (const value of ["", "  ", "red", "أسود", "#12", "#12345", "#12345g", "#c0392bff", null, undefined, 42]) {
      expect(parseVariantColor(value)).toBe(null);
    }
  });

  it("isVariantColor بيقول نفس الحكم", () => {
    expect(isVariantColor("#000000")).toBe(true);
    expect(isVariantColor("red")).toBe(false);
  });
});

describe("صفحة المنتج", () => {
  it("بتقرا اللون من الخيارات وبتطبّعه قبل العرض", () => {
    const page = read("app/s/[slug]/p/[id]/page.tsx");
    expect(page).toContain("id,label,price,stock,position,color");
    expect(page).toContain("color: parseVariantColor(variant.color)");
  });

  it("الدائرة بتظهر بس لما يكون فيه لون مكتوب", () => {
    const button = read("components/store/add-to-cart.tsx");
    expect(button).toContain("data-variant-swatch");
    expect(button).toContain("{variant.color ? (");
  });
});

describe("اديتور الخيارات", () => {
  it("بيحفظ اللون مطبّع، والخانة الفاضية بتتحفظ null", () => {
    const editor = read("app/products/variants-editor.tsx");
    expect(editor).toContain("color: parseVariantColor(row.color)");
    expect(editor).toContain("لون الخيار #c0392b (اختياري)");
  });

  it("اللون الغلط بيوقف الحفظ بالاسم قبل أي كتابة", () => {
    const editor = read("app/products/variants-editor.tsx");
    expect(editor).toContain("!isVariantColor(row.color)");
    expect(editor).toContain("مش هيكس");
  });
});

describe("القاعدة", () => {
  // رقم المايغريشن مش ثابت هنا: الأرقام بتتحجز من أكتر من فرع، فالحارس بيلاقي الملف باسمه مش برقمه.
  const migrations = readdirSync(join(root, "supabase/migrations"));
  const up = migrations.find((name) => /^\d{4}_variant_color\.sql$/.test(name)) ?? "";
  const down = migrations.find((name) => /^\d{4}_variant_color\.rollback\.sql$/.test(name)) ?? "";

  it("العمود موجود بالـmigration ومعاه rollback", () => {
    expect(up, "مايغريشن اللون مش موجود").not.toBe("");
    expect(down, "rollback اللون مش موجود").not.toBe("");
    const sql = read(join("supabase/migrations", up));
    expect(sql).toContain("add column if not exists color text");
    expect(sql).toContain("^#[0-9a-f]{6}$");
    const rollback = read(join("supabase/migrations", down));
    expect(rollback).toContain("drop column if exists color");
  });
});
