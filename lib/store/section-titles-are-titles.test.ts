// Every shelf on the page was labelled in 10px tracked capitals.
//
// «وصل حديثًا» and «كل الرف» are the two lines that tell a shopper what she is looking at, and both were
// drawn with the eyebrow style — the same size as a field label. Measured on the live store: 10px. The
// section title became a heading at 15–16px, and the VOLT round moved it to 20/800 with a hairline over
// it: a shelf title at 15px on a 1440 page still reads as a caption, and the agreement was 20/800.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const shelf = readFileSync(join(process.cwd(), "components/store/shelf.tsx"), "utf8");
const shell = readFileSync(join(process.cwd(), "components/store/shell.tsx"), "utf8");

/** `clamp(15px, 1.1vw, 16px)` at a viewport width. */
function clampAt(value: string, viewport: number): number {
  const match = /clamp\(\s*([\d.]+)px\s*,\s*([\d.]+)vw\s*,\s*([\d.]+)px\s*\)/.exec(value);
  if (!match) throw new Error(`مش clamp معروف: ${value}`);
  const [min, preferred, max] = [Number(match[1]), (Number(match[2]) / 100) * viewport, Number(match[3])];
  return Math.round(Math.min(Math.max(preferred, min), max));
}

describe("عناوين الأقسام", () => {
  it("عنوان القسم ٢٠/٨٠٠، مش 10 ولا 15", () => {
    const title = /fontSize: "(clamp\([^"]+\))"/.exec(shelf)?.[1] ?? "";
    expect(clampAt(title, 390)).toBe(18);
    expect(clampAt(title, 1440)).toBe(20);
    // الوزن ٨٠٠ وخـط فاصل فوقه: العنوان هو اللي بيفصل الأقسام، مش border-bottom في مكان تاني.
    expect(shelf).toMatch(/fontWeight: 800/);
    expect(shelf).toContain("borderTop: `1px solid ${theme.line}`");
  });

  it("بقى عنوان h2 مش eyebrow", () => {
    expect(shelf).toContain('className="st-shelf-title"');
    expect(shelf).not.toContain("<Eyebrow theme={theme}>{title}</Eyebrow>");
  });

  it("شارة الشحن مابتوعدش بكل المحافظات", () => {
    // The checkout refuses the governorates the shop has no price for; a badge that promises all of them
    // is the same broken promise the footer carried.
    expect(shell).not.toContain('["truck", "شحن لكل المحافظات"]');
    expect(shell).toContain("الشحن حسب المحافظة");
  });
});
