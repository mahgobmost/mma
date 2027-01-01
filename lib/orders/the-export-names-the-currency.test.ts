// الحارس: ملف التصدير بيقول عملة الأرقام.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/orders/page.tsx"), "utf8");

describe("the exported sheet", () => {
  it("has a currency column next to the total", () => {
    expect(page).toContain('"الإجمالي", "العملة"');
    expect(page).toContain('row.currency ?? "EGP"');
  });
});
