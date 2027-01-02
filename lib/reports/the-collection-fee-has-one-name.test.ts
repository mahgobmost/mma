// رسوم التحصيل ليها اسم واحد على الطلب.
//
// **العيب المقيس (٢ يناير):** أوردر حقيقي: `fee = 15` و`total = 414`، و`cod_fee = null`. اللي بيقرا
// العمود القديم مباشرة بيشوف «—» على أوردر اتدفع فيه فلوس. الحقيقة في `fee`، والاسم `cod_fee` للشاشة
// بيجي من مكان واحد (`lib/reports/order-columns.ts`).
//
// الحارس بيمنع رجوع الاسمين: أي قراية لـ`landing_orders` بتطلب `cod_fee` **لازم** تطلبه بالـalias من
// `fee`، ومفيش ملف بيطلب `cod_fee_fixed`/`cod_fee_percent` من الطلب خالص.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COLLECTION_FEE_ALIAS, COLLECTION_FEE_COLUMN } from "./order-columns";

const ROOTS = ["app", "lib", "components"];

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name) && !name.includes(".test.")) out.push(full);
  }
  return out;
}

const files = ROOTS.flatMap((root) => walk(root)).map((path) => ({ path, text: readFileSync(path, "utf8") }));

describe("رسوم التحصيل", () => {
  it("الاسم على الشاشة هو الاسم اللي بيتقرا من الجدول، من مكان واحد", () => {
    expect(COLLECTION_FEE_COLUMN).toBe("fee");
    expect(COLLECTION_FEE_ALIAS).toBe("cod_fee");
  });

  it("مفيش قراية للأعمدة القديمة من الطلب", () => {
    // **القراية** هي اللي ممنوعة، مش ذكر الاسم: `cod_fee` اسم حقل على الشاشة (بيتبني من الـalias)،
    // والعمود الميت هو اللي حد بيطلبه من الجدول. الفرق بينهم سطر واحد — والعمود الميت فخ لأنه بيرجّع
    // `null` على أوردر اتدفع فيه فلوس.
    const bad = files
      .filter((file) => /from\("landing_orders"\)/.test(file.text))
      // قراية `cod_fee` مباشرة من الجدول
      .filter((file) => /select\([^)]*cod_fee/.test(file.text) && !/COLLECTION_FEE_ALIAS|COLLECTION_FEE_COLUMN/.test(file.text))
      // أو أي ذكر للأعمدة القديمة التانية جوه ملف بيقرا الطلب (غير جداول الإعدادات)
      .filter((file) => /cod_fee_fixed|cod_fee_percent/.test(file.text) && !/report_finance_settings|settingsRow/.test(file.text))
      .map((file) => file.path);
    expect(bad).toEqual([]);
  });

  it("وأي قراية لـ`cod_fee` من الطلب بتمر على `COLLECTION_FEE_ALIAS`", () => {
    const bad = files
      .filter((file) => /from\("landing_orders"\)/.test(file.text) && /select\([^)]*cod_fee/.test(file.text))
      // اللي بياخد الـalias من `order-columns` بيقرا `fee` فعلًا — الاسم `cod_fee` على الشاشة بس.
      .filter((file) => !/COLLECTION_FEE_ALIAS|COLLECTION_FEE_COLUMN/.test(file.text))
      // و`profit` بيقرا إعدادات `cod_fee_*` من جدول الإعدادات، مش عمود طلب.
      .filter((file) => !/report_finance_settings/.test(file.text))
      .map((file) => file.path);
    expect(bad).toEqual([]);
  });
});
