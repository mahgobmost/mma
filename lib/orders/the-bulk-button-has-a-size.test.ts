// الحارس: مفيش زرار في شاشة الطلبات بيتولد بحجم صفر.
//
// العطل: `.eo-bulk-toggle { display: none; }` على الديسكتوب — العنصر موجود في الـDOM بعرض وارتفاع صفر:
// مش مرئي، مش بيتابَع بالكيبورد، وأي فحص بيقيسه يقول «زرار 0×0 بيمنع الوصول لإجراء موجود».
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/orders/page.tsx"), "utf8");
const baseRule = /\.eo-bulk-toggle \{([^}]*)\}/.exec(page)?.[1] ?? "";

describe("the bulk actions button", () => {
  it("is laid out, not display:none, in its base rule", () => {
    expect(baseRule).not.toContain("display: none");
    expect(baseRule).toContain("display: inline-flex");
    expect(baseRule).toContain("height: 34px");
  });

  it("does something when pressed: it folds the bar it belongs to", () => {
    expect(page).toContain("is-collapsed");
    expect(page).toContain(".eo-bulk.is-collapsed .eo-bulk-actions { display: none; }");
    expect(page).toContain("setBulkCollapsed((value) => !value)");
  });

  it("still folds to a full-width button on a phone", () => {
    expect(page).toMatch(/\.eo-bulk-toggle \{ display: inline-flex;[^}]*width: 100%/);
  });
});
