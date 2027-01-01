// الحارس: الشريط السفلي ٥٥px بأربع أدوات، على الموبايل بس، ومش فوق شريط شراء المنتج.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");
const bar = read("components/store/bottom-bar.tsx");

describe("الشريط السفلي", () => {
  it("٥٥px وأربع أدوات على الموبايل بس", () => {
    expect(bar).toContain("height:55px");
    expect(bar).toContain("@media (max-width:640px)");
    expect(bar).toContain('href={storePath(slug, "search")}');
    expect(bar).toContain('href={storePath(slug, "orders")}');
    expect(bar).toContain("OPEN_CART_EVENT");
    expect(bar).toContain("storePath(slug)");
  });

  it("بيفتح السلة كدرج، مش صفحة", () => {
    expect(bar).toContain("window.dispatchEvent(new Event(OPEN_CART_EVENT))");
  });

  it("مركّب على الرئيسية والصفحات الداخلية، ومش على صفحة المنتج", () => {
    expect(read("app/s/[slug]/page.tsx")).toContain("<StoreBottomBar");
    expect(read("components/store/frame.tsx")).toContain("<StoreBottomBar");
    expect(read("app/s/[slug]/p/[id]/page.tsx")).not.toContain("<StoreBottomBar");
  });
});
