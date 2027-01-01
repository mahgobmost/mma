// The card was the cheapest-looking thing in the shop, and it was three numbers.
//
// Measured on the live store: the price in the grid rendered at 12px, the product name at 12px in caps,
// the «جديد» badge at 9px, the nav at 10px. On a shop whose body text is 16 that reads as a leaflet. The
// scale was already written down; the card was not using it.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const shell = readFileSync(join(process.cwd(), "components/store/header-client.tsx"), "utf8");
const shelf = readFileSync(join(process.cwd(), "components/store/shelf.tsx"), "utf8");

function rule(css: string, selector: string): string {
  const at = css.indexOf(selector + "{");
  if (at < 0) throw new Error(`مفيش قاعدة ${selector}`);
  return css.slice(at + selector.length + 1, css.indexOf("}", at));
}
const size = (decl: string) => Number(/font-size:(\d+(?:\.\d+)?)px/.exec(decl)?.[1] ?? NaN);

describe("كارت المنتج: المقاسات اللي الشاري بيشوفها", () => {
  it("السعر 19px مش 12 (مقاس المرجع)", () => {
    // المرجع: السعر ١٩/٨٠٠. كان ٢٠/٧٠٠ من تعديل قديم، والنسختين الاتنين كانوا في نفس الملف —
    // واحدة منهم كانت بتغلب التانية بالترتيب. اتشالت القديمة، والرقم بقى رقم واحد.
    expect(size(rule(shell, ".st-tile-price"))).toBe(19);
    // And the digits line up in a column, which is what makes a shelf of prices readable.
    expect(rule(shell, ".st-tile-price")).toContain("tabular-nums");
  });

  it("اسم المنتج 15px بحروفه زي ما التاجر كتبها (مقاس المرجع)", () => {
    const name = rule(shell, ".st-tile-name");
    expect(size(name)).toBe(15);
    // `text-transform:uppercase` turned an Arabic-and-Latin name into shouting Latin.
    expect(name).not.toContain("uppercase");
  });

  it("النافبار 14px مش 10", () => {
    expect(size(rule(shell, ".st-nav a"))).toBe(14);
  });

  it("بادج «جديد» 12px مش 9", () => {
    const badge = shelf.slice(shelf.indexOf("جديد") - 420, shelf.indexOf("جديد"));
    expect(/fontSize: 12\b/.test(badge)).toBe(true);
    expect(/fontSize: 9\b/.test(badge)).toBe(false);
    expect(badge).not.toContain("textTransform");
  });
});
