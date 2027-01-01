// الحارس: صفحة المنتج بستايل المرجع — بوكس شراء بحدود وradius ٢٠، زر ٥٦px/١٨-٨٠٠، تايلز ٤ أعمدة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("صفحة المنتج", () => {
  it("بوكس الشراء بحدود وظل وradius ٢٠", () => {
    const page = read("app/s/[slug]/p/[id]/page.tsx");
    expect(page).toContain("borderRadius: 20");
    expect(page).toContain("0 10px 30px rgba(30,42,90,.06)");
  });

  it("زر الشراء ٥٦px وعرض كامل و١٨/٨٠٠", () => {
    const button = read("components/store/add-to-cart.tsx");
    expect(button).toContain("minHeight: 56");
    expect(button).toContain("fontSize: 18, fontWeight: 800");
    expect(button).toContain('width: "100%"');
  });

  it("تايلز التصميمات ٤ أعمدة", () => {
    expect(read("components/store/product-gallery.tsx")).toContain('gridTemplateColumns: "repeat(4, minmax(0, 1fr))"');
  });

  it("المعرض sticky", () => {
    expect(read("app/s/[slug]/p/[id]/page.tsx")).toContain('position: "sticky"');
  });
});
