// `<a>` حوالين `<button>` HTML غير صالح، وبيكسر الـfocus.
//
// `/project` كان `<Link>` جواه `<Button>`: المتصفح بيصلّح الشجرة بنفسه، والكيبورد وقارئ الشاشة
// مايوصلوش للزرار. اللينك بقى هو الزرار — نفس شكل الزرار الثانوي، و`<a>` واحد.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const project = readFileSync("app/project/page.tsx", "utf8");

describe("زرار المخرجات في /project", () => {
  it("لينك بشكل زرار، مش زرار جوه لينك", () => {
    expect(project).not.toMatch(/<Link[^>]*href=\{`\/outputs[\s\S]{0,200}<Button/);
    expect(project).toContain("textDecoration: \"none\"");
  });

  it("وبيوصل للمخرجات", () => {
    expect(project).toContain("/outputs/?id=");
  });
});
