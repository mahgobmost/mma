// «الصلاحية تتعطّل مش تختفي» مكتملة بس الزرار المقفول لازم يقول ليه بنص ظاهر. الـ`title` مش بيبان على
// الموبايل ومش بيتشاف في فحص.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/orders/page.tsx"), "utf8");

describe("سبب الزرار المقفول مكتوب على الشاشة", () => {
  it("الأرشفة ظاهرة ومتعطّلة، وجنبها السبب", () => {
    expect(page).toContain("أرشفة");
    expect(page).toContain('role="status"');
    expect(page).toContain("دورك في المساحة بيسمح بالعرض بس");
  });

  it("والسبب مش في title لوحده", () => {
    expect(page).toContain("roleWhy ??");
  });
});
