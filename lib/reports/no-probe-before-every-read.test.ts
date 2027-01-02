// `select product_id limit 1` قبل كل قراية كان بيكلّف ١.٠–٢.٩ ثانية على ١٠٠ ألف أوردر — وهو بيقرا صفر صفوف.
//
// المقاس على `qa.scale.0101b`: المرحلة `columns` = 1,023 مللي (ونداء تاني 2,923 مللي)، من أصل 4,750 مللي.
// الحل: نقرا بالعمود، ولو القاعدة رفضته لأنه مش موجود نعيد القراية من غيره — مرة واحدة، وبس لما يكون ناقص.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");

describe("مفيش probe قبل القراية", () => {
  it("مفيش `select(\"product_id\")` لوحده ولا محطة `columns`", () => {
    expect(route).not.toContain('select("product_id").limit(1)');
    expect(route).not.toContain('clock.mark("columns")');
  });

  it("وبنعيد القراية من غير العمود لما يكون ناقص فعلًا", () => {
    expect(route).toMatch(/const missingProductColumn = \(message: string\) =>/);
    expect(route).toMatch(/if \(ordersRead\.error && missingProductColumn\(ordersRead\.error\)\) \{/);
    expect(route).toMatch(/orderColumns = base;/);
  });

  it("والعمود بيتقرا في الحالة العادية", () => {
    expect(route).toMatch(/let orderColumns = `\$\{base\},product_id`;/);
  });
});
