// «ماحصلشت الباسورد الجديد لازم 8 حروف على الأقل» — اللي اتشاف على `/security`. العنوان كان
// **«ماحصلتش»** والجسم «تغيير الباسورد…»، فالاتنين اتقراوا كلمة واحدة مكسورة. العنوان لازم يبقى كلمة
// كاملة، والجسم جملة كاملة تحته.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { withoutRepeatedTitle } from "./error-text";

const root = process.cwd();

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const path = join(dir, name);
    if (statSync(join(root, path)).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(tsx?)$/.test(name)) out.push(path);
  }
  return out;
}

describe("عنوان البانر كلمة كاملة", () => {
  it("مفيش عنوان «ماحصلتش» — دي «ماحصلش» + أول حرف من الجسم", () => {
    const offenders: string[] = [];
    for (const file of [...sources("app"), ...sources("components")]) {
      const text = readFileSync(join(root, file), "utf8");
      if (text.includes('title="ماحصلتش"')) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });

  it("والعنوان الصح بيطلع الجسم كامل من غير لزق", () => {
    expect(withoutRepeatedTitle("ماحصلش", "تغيير الباسورد — الباسورد الجديد لازم 8 حروف على الأقل.")).toBe(
      "تغيير الباسورد — الباسورد الجديد لازم 8 حروف على الأقل.",
    );
    // والعنوان اللي بيتكرر في الجسم بيتشال مرة واحدة بس، والباقي يفضل جملة.
    expect(withoutRepeatedTitle("الحفظ ماحصلش", "الحفظ ماحصلش: الشبكة قطعت.")).toBe("الشبكة قطعت.");
  });

});
