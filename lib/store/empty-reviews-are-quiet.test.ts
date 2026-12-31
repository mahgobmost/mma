// The loudest line on the page was the one saying there is nothing on it.
//
// A shop with no reviews printed a bordered band with a 30px display sentence across it — and the product
// page printed the same news twice, in two fields a few lines apart. An empty state is a note, not a
// headline.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const carousel = readFileSync(join(process.cwd(), "components/store/reviews-carousel.tsx"), "utf8");
const empty = carousel.slice(0, carousel.indexOf("return (\n    <section style={{ padding: \"clamp(48px"));

describe("تقييمات فاضية", () => {
  it("سطر صغير باهت، مش عنوان 30px", () => {
    const block = carousel.slice(carousel.indexOf("if (!items.length)"), carousel.indexOf("return (\n    <section style={{ padding: \"clamp(48px"));
    expect(block).toContain("fontSize: 15");
    expect(block).not.toContain("clamp(20px, 2.4vw, 30px)");
    expect(block).toContain("color: theme.muted");
  });

  it("نصها مش نص صفحة المنتج", () => {
    const block = carousel.slice(carousel.indexOf("if (!items.length)"), carousel.indexOf("return (\n    <section style={{ padding: \"clamp(48px"));
    expect(block).not.toContain("لسه مفيش تقييمات");
    expect(block).toContain("أول تقييم هيظهر هنا");
  });
});
