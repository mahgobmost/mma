// الحارس: التصدير بيقول إنه حصل، وبكام سطر — مش سطر رمادي صغير في آخر الشريط.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/orders/page.tsx"), "utf8");

describe("exporting the orders", () => {
  it("announces the file that landed, with the count and the name", () => {
    expect(page).toContain("الملف اتنزّل");
    expect(page).toContain("exported.rows");
    expect(page).toContain('role="status"');
  });

  it("says it is working while the file is being built", () => {
    expect(page).toContain("setExporting(true)");
    expect(page).toContain("بيجهّز الملف…");
  });

  it("still says why when it fails", () => {
    expect(page).toContain("التصدير مامشيش");
  });
});
