// «1 / 0 مكتمل» على الموبايل بدل «0 / 1».
//
// في سياق RTL الرقمين حوالين «/» بيتقلبوا، والرقمين لوحدهم مش بيقولوا مين البسط. الكلمة بينهم («من»)
// بتحدد الترتيب في الاتجاهين. الحارس بيمنع رجوع الشكل القديم في أي شاشة.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ratioText, ratioWithLabel } from "./ratio";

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

describe("الكسر بيتقري بالترتيب الصح", () => {
  it("«0 من 1» — والأرقام لاتينية زي باقي الشاشات", () => {
    expect(ratioText(0, 1)).toBe("0 من 1");
    expect(ratioText(3, 12)).toBe("3 من 12");
    expect(ratioWithLabel(0, 1, "مكتمل")).toBe("0 من 1 مكتمل");
    expect(ratioWithLabel(3, 12, "")).toBe("3 من 12");
  });

  it("والقيم الغريبة مابتكسرش الشاشة", () => {
    expect(ratioText(Number.NaN, 5)).toBe("0 من 5");
    expect(ratioText(-3, Number.NaN)).toBe("0 من 0");
    expect(ratioText(2.6, 4.2)).toBe("3 من 4");
  });

  it("ومفيش «x / y» في أي شاشة", () => {
    // الرابط (`${href}/${suffix}`) مش كسر: مفيش مسافة حوالين الشرطة.
    const offenders: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      source.split("\n").forEach((line, index) => {
        if (/\$\{[^}]*\}\s+\/\s+\$\{/.test(line)) offenders.push(`${file}:${index + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it("والشاشات اللي كانت بتعرض كسر بتستعمل الدالة", () => {
    expect(readFileSync(join(root, "app/project/page.tsx"), "utf8")).toContain("ratioWithLabel(stats.done, stats.total");
    expect(readFileSync(join(root, "app/themes/theme-editor.tsx"), "utf8")).toContain("ratioText(changed, fields.length)");
    expect(readFileSync(join(root, "components/studio/SectionLibrary.tsx"), "utf8")).toContain("ratioText(entries.filter");
  });
});
