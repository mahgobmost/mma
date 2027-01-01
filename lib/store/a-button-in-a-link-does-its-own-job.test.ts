// «ضيفه للسلة» على كارت المنتج كان بيفتح صفحة المنتج بدل ما يضيف: الزرار جوّه `<Link>` بيغلف الكارت،
// فالضغط بينفّذ سلوك اللينك كمان. الزرار لازم يعمل شغله ويمنع اللينك.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const quickAdd = readFileSync(join(process.cwd(), "components/store/quick-add.tsx"), "utf8");
const shelf = readFileSync(join(process.cwd(), "components/store/shelf.tsx"), "utf8");
const landing = readFileSync(join(process.cwd(), "app/s/[slug]/page.tsx"), "utf8");

describe("الزرار جوّه اللينك", () => {
  it("بيضيف للسلة ويمنع تنقّل اللينك", () => {
    expect(quickAdd).toContain("event.preventDefault()");
    expect(quickAdd).toContain("event.stopPropagation()");
  });

  it("والكارت فعلًا بيحط الزرار جوّه لينك — عشان السبب يفضل مكتوب", () => {
    const inLink = (source: string) => /<Link[\s\S]{0,900}<QuickAdd/.test(source);
    expect(inLink(shelf) || inLink(landing)).toBe(true);
  });
});
