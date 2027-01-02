// شاشة الشحن بتقرا المساحة المختارة، مش آخر صفحة في القاعدة.
//
// العطل المقيس: مساحة `viewer3.qa` عندها ٢٧ صف شحن كلهم `price = null`، والشاشة كانت بتعرض «٢٧ متسعّر»
// وأسعار مساحة تانية (`ws12`) — لأن الاستعلام كان بياخد آخر ٦٠ صفحة **من أي مساحة** وبيختار واحدة.
// والأخطر: زرار الحفظ بيقفل، لأن الدور اللي جاي مع المساحة الغلط مش دور المالك — فالمالك مش قادر يسعّر
// شحنه ولا يعمل أوردر.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const page = readFileSync(join(root, "app/shipping/page.tsx"), "utf8");
const code = page
  .split("\n")
  .filter((line) => !line.trim().startsWith("//"))
  .join("\n");

describe("شاشة الشحن", () => {
  it("بتاخد المساحة من المصدر الواحد", () => {
    expect(code).toContain("activeWorkspaceId(");
  });

  it("وقراية الصفحات مقصورة على المساحة دي", () => {
    // `from("landing_pages")` لازم يتلوه فلتر مساحة — مش قراية كل الصفحات واختيار واحدة.
    const at = code.indexOf('from("landing_pages")');
    expect(at).toBeGreaterThan(-1);
    const chain = code.slice(at, at + 400);
    expect(chain).toContain('.eq("workspace_id", active.id)');
    expect(chain).not.toMatch(/\.limit\(60\)\s*\n\s*if \(read\.error\)/);
  });

  it("وأسعار الشحن بتتقرا بنفس مساحة الصفحة", () => {
    expect(code).toContain('from("shipping_rates")');
    expect(code).toMatch(/eq\("workspace_id", wsId\)/);
  });
});
