// A review the merchant believes she hid, still on the storefront.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(join(process.cwd(), "app/reviews/page.tsx"), "utf8");

describe("المراجعات", () => {
  it("الإظهار والإخفاء بيتأكدوا", () => {
    expect(source).toMatch(/\.update\(\{ status: next \}\)\.eq\("id", row\.id\)\.select\("id"\)/);
    expect(source).toContain("المراجعة ماتغيّرتش");
  });
});
