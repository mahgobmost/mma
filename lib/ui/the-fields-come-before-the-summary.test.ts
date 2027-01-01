// شاشة البراند برين على الموبايل: أول حقل كان بيظهر بعد شاشتين من كارت «الاكتمال»، والعنوان في الهيدر
// بيتقص («البراند برين — مروح…»). اللي فاتح الشاشة عايز يكتب، مش يقرا ملخص.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("البراند برين: الحقول الأول", () => {
  const page = read("app/project/page.tsx");

  it("أول قسم بييجي قبل كارت الاكتمال", () => {
    const firstField = page.indexOf("title={section.label}");
    const summary = page.indexOf('<Card title="الاكتمال"');
    expect(firstField).toBeGreaterThan(-1);
    expect(summary).toBeGreaterThan(-1);
    expect(firstField).toBeLessThan(summary);
  });

  it("والهيدر مايحطش اسم المنتج جنب اسم الشاشة — ده اللي كان بيتقص", () => {
    expect(page).not.toContain("البراند برين — ${project.product_name}");
    expect(page).toContain('<Shell title="البراند برين">');
  });
});
