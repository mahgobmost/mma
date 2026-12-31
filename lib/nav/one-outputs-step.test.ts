// خطوة مخرجات واحدة، ولينك بشكل زرار مش زرار جوه لينك.
//
// (١) الدليل كان فيه خطوتين لنفس الشاشة: «شغّل السلسلة» على /run (اللي مكانش موجود أصلًا) و«راجع
// المخرجات» على /outputs. خطوتين لنفس الوجهة بيخلّوا التاجر يحس بشغل مش فاهمه — فبقيت واحدة.
// (٢) `/project` كان فيه `<a>` حوالين `<button>`: HTML غير صالح، والـfocus بيتكسر — الكيبورد وقارئ
// الشاشة مايوصلوش للزرار.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const onboarding = readFileSync("app/onboarding/page.tsx", "utf8");
const project = readFileSync("app/project/page.tsx", "utf8");

describe("دليل البداية", () => {
  it("فيه خطوة مخرجات واحدة بس", () => {
    expect(onboarding.match(/href: `\/outputs\//g)?.length).toBe(1);
    expect(onboarding).not.toMatch(/href: `\/run\//);
  });

  it("وبتعدّ التشغيلات والمخرجات مع بعض", () => {
    expect(onboarding).toMatch(/done: state\.outputs > 0 \|\| state\.runs > 0/);
  });
});
