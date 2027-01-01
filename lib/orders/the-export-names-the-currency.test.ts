// الحارس: ملف التصدير بيقول عملة الأرقام.
//
// الملف بقى بيتولّد على السيرفر (`app/api/orders/export`)، والاختبار بيقرا من هناك — نفس العمود، مكان
// جديد. لو رجع للشاشة يوم، الحارس هيفشل ويقول إن العمود مش في مكانه.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const route = readFileSync(join(process.cwd(), "app/api/orders/export/route.ts"), "utf8");

describe("the exported sheet", () => {
  it("has a currency column next to the total", () => {
    expect(route).toContain('"الإجمالي", "العملة"');
    expect(route).toContain('row.currency ?? "EGP"');
  });
});
