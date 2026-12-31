// /studio بيحوّل على /pages — واللينكات اللي بتوديه لازم تودي الـ/pages نفسها.
//
// الراوت بيفضل عشان الروابط القديمة (بوكمارك، رسالة، ريل نسخة قديمة) ماتبقاش 404. لكن لينك في الشاشة
// بيودّي على تحويلة بيسيب المستخدم مش عارف هو غلط ولا اتنقل — فالقوايم بتشاور على الوجهة.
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
["app", "components", "lib"].forEach((dir) => walk(join(root, dir)));

describe("لينك المحرر", () => {
  it("مفيش لينك في الكود بيودّي على /studio", () => {
    const offenders = files.filter((file) => /(?:href|movedTo)[^\n]*["'`]\/studio["'`]/.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("التحويلة نفسها موجودة للروابط القديمة", () => {
    const page = readFileSync(join(root, "app/studio/page.tsx"), "utf8");
    expect(page).toContain('redirect("/pages")');
  });
});
