// المنتج الممسوح بيختفي من كل شاشة بتقرا الكتالوج، مش من القايمة اللي اتعمل فيها الزرار بس.
//
// المسح علامة (`deleted_at`)، والقاعدة بترفض بيعه. لكن كل قراءة من `store_products` من غير الفلتر لسه
// بتشوفه: واجهة المتجر، السلة، الدفع، البحث، المجموعات، التقارير، وشاشات التاجر. الصف موجود — والمفروض
// مايتشافش.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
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
walk(join(root, "components"));
// `app/api/**` is the route layer, not these screens: its reads are reported separately, and a test here
// that failed on them would block every screen fix until the routes catch up.
for (const name of readdirSync(join(root, "app"))) {
  if (name === "api") continue;
  const full = join(root, "app", name);
  if (statSync(full).isDirectory()) walk(full);
  else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) files.push(full);
}

describe("المنتج الممسوح", () => {
  it("كل قراءة من store_products في الشاشات بتستثنيه", () => {
    const offenders = files.filter((file) => {
      const source = readFileSync(file, "utf8");
      if (!source.includes('from("store_products")')) return false;
      // The storefront's home page asks for the column in its wide read and filters in code, so it can
      // still serve a database that has not run the migration yet.
      if (file.endsWith("app/s/[slug]/page.tsx")) return false;
      return !source.includes("deleted_at");
    });
    expect(offenders).toEqual([]);
  });

  it("المتجر بيرفض صفحة المنتج الممسوح", () => {
    const page = readFileSync(join(root, "app/s/[slug]/p/[id]/page.tsx"), "utf8");
    // القراية بقت على دالتين (واسعة + ضيقة) عشان نسخ الصور؛ الشرط نفسه في `readProduct`.
    const reader = page.slice(page.indexOf("const readProduct ="), page.indexOf("const wideProduct"));
    expect(reader).toContain('.is("deleted_at", null)');
    // والاستعلامين بيمشوا من نفس الدالة — يعني الشرط مش بيتكرر وينسى في واحدة.
    expect(page).toContain("readProduct(`${PRODUCT_COLUMNS},image_800_url,image_390_url`).maybeSingle()");
    expect(page).toContain("readProduct(PRODUCT_COLUMNS).maybeSingle()");
    // …and the not-found path is the same one a switched-off product takes.
    expect(page).toContain("notFound()");
  });
});
