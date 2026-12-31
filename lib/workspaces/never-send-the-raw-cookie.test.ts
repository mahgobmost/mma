// الكوكي تلميح، مش أمر — ومابيتبعتش كأنها أمر.
//
// `mma_ws` عمرها سنة، فأي حد سجّل على متصفح كان فيه حساب تاني بيبعت مساحة مش بتاعته في هيدر
// `x-workspace-id`. السيرفر بيرفضها بـ«مش لاقي المتجر ده على حسابك»، والصفحة نفسها بتقرا بالمساحة
// الصح — فالتاجر شايف متجره ومش قادر يحفظ فيه. الهيدر لازم يبقى المساحة اللي الشاشة حلّتها فعلاً.
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const files: string[] = [];
function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) files.push(full);
  }
}
walk(join(root, "app"));
walk(join(root, "components"));
walk(join(root, "lib"));

describe("هيدر المساحة", () => {
  it("مافيش شاشة بتبعت الكوكي الخام", () => {
    const offenders = files.filter((file) => {
      const source = readFileSync(file, "utf8");
      return /x-workspace-id":\s*chosenWorkspace\(\)/.test(source);
    });
    expect(offenders).toEqual([]);
  });

  it("ومن بيبعت الهيدر بيبعته من الحالة", () => {
    const products = readFileSync("app/products/page.tsx", "utf8");
    expect(products).toContain('...(workspaceId ? { "x-workspace-id": workspaceId } : {})');
    const form = readFileSync("app/products/product-form.tsx", "utf8");
    expect(form).toContain('...(workspaceId ? { "x-workspace-id": workspaceId } : {})');
    expect(form).not.toContain("chosenWorkspace");
  });

  it("والفورم بياخد المساحة من الصفحة اللي حلّتها", () => {
    const products = readFileSync("app/products/page.tsx", "utf8");
    expect(products).toMatch(/<ProductForm[\s\S]{0,400}workspaceId=\{workspaceId\}/);
  });
});
