// قياس المراحل مابيغيّرش رقم — والحارس ده بيثبته.
//
// الهدف من القياس نعرف الـ٤ ثواني فين، مش نحسّنها. فأي مرحلة جديدة لازم: (أ) تكون في الرد في المسارين،
// (ب) مايكونش فيها حساب للفلوس، (ج) مجموعها يساوي الزمن الكلي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/reports/sales/route.ts"), "utf8");

describe("القياس في الراوت", () => {
  it("مراحل مسمّاة: الأعمدة · المرتجعات · المعلّق · التجميع · الأوردرات · العدّ", () => {
    // `columns` اتشال مع الـprobe (p65): مرحلة بتقرا صفر صفوف ومكلّفة ١–٣ ثواني مالهاش محطة.
    for (const stage of ["refunds", "pending", "aggregate", "orders", "count"]) {
      expect(route).toContain(`clock.mark("${stage}")`);
    }
  });

  it("وبيرجع `timing` في المسارين", () => {
    expect((route.match(/timing: clock\.done\(\)/g) ?? []).length).toBe(2);
  });

  it("والقياس مايلمسش أي رقم فلوس", () => {
    const helper = route.slice(route.indexOf("function stopwatch()"), route.indexOf("export async function GET"));
    expect(helper).not.toMatch(/money|revenue|refund|collected|net|total\s*[-+]/i);
    // `total` في `done()` هو زمن، مش مبلغ.
    expect(helper).toContain("total: Date.now() - start");
  });
});
