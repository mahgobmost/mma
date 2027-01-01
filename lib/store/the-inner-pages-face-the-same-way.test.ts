// الحارس: كل صفحة متجر بتواجه نفس الاتجاه.
//
// اتقاس على الحي: `<html dir="rtl">` صح في كل الصفحات، لكن الغلاف `.st-page` في الصفحات الداخلية كان
// `dir="ltr" lang="en"` — فالهيدر بيتقلب (nav.x=36 مقابل 813 على الرئيسية) والنص يتداخل في السلة.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith(".tsx") && !name.includes(".test.")) out.push(path);
  }
  return out;
}

describe("اتجاه المتجر", () => {
  it("مفيش غلاف متجر بـltr/en", () => {
    const offenders = walk(join(root, "app/s")).concat(walk(join(root, "components/store")))
      .filter((file) => readFileSync(file, "utf8").includes('className="st-page" dir="ltr"'));
    expect(offenders).toEqual([]);
  });

  it("الإطار بيواجه rtl وar", () => {
    const frame = readFileSync(join(root, "components/store/frame.tsx"), "utf8");
    expect(frame).toContain('dir="rtl"');
    expect(frame).toContain('lang="ar"');
  });
});
