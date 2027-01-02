// «٣٤٩» و«1,200» مش خطأ مستخدم — دول الطريقة اللي التاجر المصري بيكتب بيها.
//
// The form used to send whatever was typed and let the server decide, so a number it could not read came
// back as one banner over the whole form («البيانات اللي دخلتها مش مقبولة») with no field named. The
// parser already reads Arabic-Indic digits, Persian digits, ٬ and ٫; the form now uses it for every numeric
// field, says which field is wrong, and sends numbers.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseMoney } from "@/lib/store/price";

const form = readFileSync(join(process.cwd(), "app/products/product-form.tsx"), "utf8");

describe("أرقام الفورم", () => {
  it("البارس بيقبل اللي التاجر بيكتبه فعلاً", () => {
    expect(parseMoney("٣٤٩")).toBe(349);
    expect(parseMoney("1,200")).toBe(1200);
    expect(parseMoney("١٬٢٠٠")).toBe(1200);
    expect(parseMoney("349.50")).toBe(349.5);
    expect(parseMoney("٣٤٩٫٥")).toBe(349.5);
    expect(parseMoney("abc")).toBeNull();
  });

  it("كل خانة رقمية بتتحلل قبل أي طلب، والرسالة على الخانة", () => {
    expect(form).toContain('read("price", "السعر", price)');
    expect(form).toContain('read("salePrice", "قبل الخصم", salePrice)');
    expect(form).toContain('read("lowStockAt", "تنبيه المخزون", lowStockAt)');
    expect(form).toContain('read("stock", "الكمية", stock)');
    // الجملة نفسها انتقلت لمكان واحد (`lib/products/money-fields.ts`) اللي مسار الحفظ بيقرا منه،
    // فالفورم بينده الدالة ومابيكرّرش النص.
    expect(form).toContain("readMoneyInput(");
    expect(readFileSync("lib/products/money-fields.ts", "utf8")).toContain("مش رقم — اكتبه 349");
    // The sentence is shown on the field itself, not only in the banner above the form.
    // السعر بقى بيمر على الحقل الموحّد: خطأ الفورم أو خطأ الرقم (الغموض/المدى)، والاتنين على الخانة.
    expect(form).toContain("error={fieldError.price ?? priceState.issue ?? null}");
    expect(form).toContain("error={fieldError.salePrice ?? null}");
    expect(form).toContain("error={fieldError.lowStockAt ?? null}");
    expect(form).toContain("error={fieldError.stock ?? null}");
  });

  it("المرفوض بيوقف الحفظ قبل ما يبعت، والسليم بيتبعت أرقام", () => {
    const save = form.slice(form.indexOf("const save = async () => {"));
    const guard = save.indexOf("if (Object.keys(problems).length) return;");
    const send = save.indexOf('fetch("/api/products/save"');
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(send);
    // الأرقام بتتوصل للطلب، بس مش بالعمود الغلط: «السعر» و«قبل الخصم» بيدخلوا `priceColumns` اللي
    // بيحط كل واحد في عموده الصح (`sale_price <= price`). الحارس بيسأل عن المعنى مش عن سطر حرفي.
    expect(save).toContain("priceColumns({ selling: numbers.price ?? null, list: numbers.salePrice ?? null })");
    expect(save).not.toMatch(/price:\s*numbers\.price/);
    expect(save).toContain("lowStockAt: numbers.lowStockAt ?? null");
  });
});
