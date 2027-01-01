// الحارس: شريط أدوات الكولكشن — العدد والترتيب، وبلا جافاسكريبت.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/s/[slug]/collection/[name]/page.tsx"), "utf8");

describe("شريط أدوات الكولكشن", () => {
  it("العدد وترتيب في نفس الصف", () => {
    expect(page).toContain("st-coll-tools");
    expect(page).toContain("عرض ${rows.length} منتج");
  });

  it("الترتيب قايمة في فورم، مش onChange", () => {
    expect(page).toContain("<select");
    expect(page).toContain('name="sort"');
    expect(page).toContain('method="get"');
    // اللي بيتقاس هو معالج في الـJSX، مش كلمة في تعليق: التعليق نفسه بيشرح إن القايمة بلا onChange.
    expect(page).not.toMatch(/onChange=\{/);
  });

  it("الخيارات من SORTS نفسها", () => {
    expect(page).toContain("SORTS.map((entry) =>");
  });
});
