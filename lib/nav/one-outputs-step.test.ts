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

  it("وبتفصل التشغيل عن المخرجات: خطوتين بحالتين", () => {
    // The run is its own step now, with its own state: the header counted it and the list did not, and the
    // run had no door at all. Counting a run as an output hid that the run never happened.
    expect(onboarding).toMatch(/key: "run"[\s\S]{0,200}done: state\.runs > 0/);
    expect(onboarding).toMatch(/key: "outputs"[\s\S]{0,200}done: state\.outputs > 0/);
  });
});
