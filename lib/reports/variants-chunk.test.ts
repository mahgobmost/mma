// الحد المقيس لطول فلتر `.in()` في PostgREST.
//
// العطل: `.in("product_id", [...])` بـ٧٠٠ معرّف (٢٥,٨٩٩ حرف) → «Request headers too large»،
// و٥٠٠ (١٨,٤٩٩) بيعدي. الشاشة كانت بتفشل بـ`variants_read_failed` والسبب مش مكتوب — فضيّعنا ساعة
// بنظن إن السبب في الصفحات.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/reports/inventory/route.ts"), "utf8");

function numberConst(text: string, name: string): number | null {
  const match = text.match(new RegExp(`const ${name} = (\\d+);`));
  return match ? Number(match[1]) : null;
}

describe("شريحة الخيارات", () => {
  it("الشريحة تحت الحد المقيس بـمسافة", () => {
    const chunk = numberConst(route, "CHUNK");
    expect(chunk).not.toBeNull();
    // ٥٠٠ معرّف عدّى في القياس، ٧٠٠ اترفض. بنسيب مسافة: ٤٠٠.
    expect(chunk!).toBeLessThanOrEqual(400);
    // وأكبر من ١٠٠ القديمة، اللي كانت بتعمل ٢٠ نداء لمتجر ٢٠٠٠ منتج.
    expect(chunk!).toBeGreaterThan(100);
  });

  it("في تصغير تلقائي لو الرابط طويل: بيرجع لنفس الشريحة مش بيفشل", () => {
    expect(route).toMatch(/headerTooLarge/);
    expect(route).toMatch(/chunkSize = MIN_CHUNK/);
    expect(route).toMatch(/continue;/);
    expect(numberConst(route, "MIN_CHUNK")).toBeGreaterThan(0);
  });

  it("فشل القراية بيرجّع نص القاعدة في detail، مش الكود لوحده", () => {
    // الكود لوحده («variants_read_failed») مش تشخيص — وده اللي ضيّع الوقت.
    expect(route).toMatch(/function refused\([\s\S]{0,400}?detail/);
    expect(route).toMatch(/fail\(400, code, message, error\?\.message \?\? null\)/);
  });
});
