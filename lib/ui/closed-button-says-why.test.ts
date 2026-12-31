// زرار مقفول لازم يبان مقفول ويقول السبب — على الشاشة، مش في tooltip.
//
// الحادثة: «اعملي متجرك» في /themes كان `disabled` وبيسيب لون الأكسنت بتاعه، فبيقرا كزرار شغال؛
// التاجر يدوس ومفيش حاجة تحصل، والسبب الوحيد في `title` — وموبايل مابيعرضش tooltip. و«احفظي الصفحات»
// في /store-pages كان مقفول من غير أي سبب ولا tooltip أصلًا.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const kit = readFileSync("components/ui/kit.tsx", "utf8");
const themes = readFileSync("app/themes/page.tsx", "utf8");
const storePages = readFileSync("app/store-pages/page.tsx", "utf8");

describe("الزرار المقفول", () => {
  it("بيلبس شكل مقفول في الكِت، مش لون الأكسنت", () => {
    expect(kit).toMatch(/off \? \{ background: t\.sunken, color: t\.muted, border:/);
  });

  it("و/themes بيكتب السبب تحت الزرار", () => {
    expect(themes).toMatch(/createWhy = roleMessage \?\?/);
    expect(themes).toMatch(/\{!canManage \? \([\s\S]{0,200}\{createWhy\}/);
  });

  it("وحالة «بنتأكد» ليها جملتها من الحالة نفسها", () => {
    // roleMessage بيجي من useTeamRole: «بنتأكد من صلاحيتك…» في checking، ورسالة تانية لكل حالة.
    expect(themes).toMatch(/message: roleMessage \} = useTeamRole\(workspaceId\)/);
  });

  it("و«احفظي الصفحات» مابقاش مقفول بلا سبب", () => {
    expect(storePages).toMatch(/title=\{page \? undefined : "مفيش صفحة متجر تنحفظ/);
    expect(storePages).toMatch(/مفيش صفحة متجر تنحفظ عليها/);
  });
});
