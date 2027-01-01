// `/s/<slug>` بيرجّع **200** لصفحة مش موجودة (اتقاس بالـcurl: `200`)، و`/l/<id>` بيرجّع **404**.
// السبب `app/s/[slug]/loading.tsx`: الـloading boundary بيخلي الراوت يبعت الهيدرز (200) قبل ما
// `notFound()` يتحل، فالستاتس بيتقفل على 200 والجسم يفضل هيكل عظمي. زائر بيشوف صفحة فاضية بتفضل تحمّل،
// وجوجل بيفهرس 200 بدل ما يشيل الصفحة.
//
// الحل: مفيش loading boundary على مسارات المتجر — الحالة الصح أهم من هيكل عظمي.
import { describe, expect, it } from "vitest";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...files(path));
    else out.push(path);
  }
  return out;
}

describe("المتجر اللي مش موجود بيرجّع 404", () => {
  it("مفيش `loading.tsx` تحت `/s`", () => {
    const loaders = files(join(root, "app/s")).filter((path) => path.endsWith("loading.tsx"));
    expect(loaders.map((path) => path.slice(root.length + 1))).toEqual([]);
  });

  it("والصفحة نفسها بتقول `notFound` لما المتجر مش شغّال", () => {
    const page = require("node:fs").readFileSync(join(root, "app/s/[slug]/page.tsx"), "utf8") as string;
    expect(page).toContain("if (!store) return notFound();");
  });
});
