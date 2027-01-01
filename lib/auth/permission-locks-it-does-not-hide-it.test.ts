// الصلاحية بتقفل الإجراء، مش بتخفي الشاشة.
//
// عضو مشاهد فتح `/settings` فلقى زرار الحفظ مقفول والسبب في `title` بس (مش مكتوب)، و`/products`
// مالقاش «أرشفة» خالص، و`/org` مالقاش حقل الميزانية. المخفي بيخلّي العضو يفتكر إن المنتج مافيهوش
// الحاجة أصلاً — وده أسوأ من القفل، لأن المخفي مش بيظهر في أي فحص تلقائي.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const files: string[] = [];
function walk(dir: string) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.tsx$/.test(name) && !/\.test\./.test(name)) files.push(full);
  }
}
["app", "components"].forEach((dir) => walk(join(root, dir)));

const read = (path: string) => readFileSync(path.startsWith("/") ? path : join(root, path), "utf8");

/** `{canManage ? <Button …` — عنصر تحكم مخفي بدور. */
const HIDDEN_CONTROL = /\{(?:canManage|canEdit|isOwner|role === "owner")\s*\?\s*\(?\s*<(?:Button|button)\b/;

describe("الصلاحية بتقفل مش بتخفي", () => {
  it("مفيش عنصر تحكم مخفي بدور في أي شاشة", () => {
    const offenders: string[] = [];
    for (const file of files) {
      read(file).split("\n").forEach((line, index) => {
        if (HIDDEN_CONTROL.test(line)) offenders.push(`${file.replace(root + "/", "")}:${index + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it("وشاشة الإعدادات بتقول السبب مكتوب، مش في title بس", () => {
    const settings = read("app/settings/page.tsx");
    expect(settings).toContain("roleLoading || canManage ? null : (");
    expect(settings).toContain("{roleWhy}");
  });

  it("والمنتجات: أرشفة وتعديل موجودين ومقفولين، والسبب بانر", () => {
    const products = read("app/products/page.tsx");
    expect(products).toContain("disabled={roleLoading || !canManage}");
    expect(products).toContain("أرشفة");
    expect(products).toContain("تعديل المنتج");
    expect(products).toContain("<Banner tone=\"info\" title=\"دورك مشاهد — الكتالوج بيتقرا بس\">");
    // ومفيش رجوع للشكل المخفي.
    expect(products).not.toContain("{canManage && !product.deleted_at ? (");
    expect(products).not.toContain("{canManage ? (\n                  <Button");
  });

  it("والميزانية في /org حقل ظاهر مقفول، مش حقل مخفي", () => {
    const org = read("app/org/page.tsx");
    expect(org).toContain("disabled={!usageVisible}");
    expect(org).toContain("سقف الميزانية بيتعدّل من حساب المالك");
  });

  it("والحقل المقفول بيبان مقفول فعلًا", () => {
    // `Input` مابقتش تقبل `disabled` وتتجاهله: بتقفله وبتلوّنه.
    const kit = read("components/ui/kit.tsx");
    expect(kit).toContain("disabled?: boolean;");
    expect(kit).toContain("disabled={disabled}");
    expect(kit).toContain("cursor: \"not-allowed\"");
  });
});
