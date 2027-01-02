import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const bar = readFileSync("components/store/dept-bar.tsx", "utf8");

describe("شريط الفئات على الموبايل", () => {
  it("بيسحب أفقيًا، والتدرّج بيظهر بس لما فيه محتوى مخفي", () => {
    expect(bar).toContain("overflow-x:auto");
    // التدرّج مربوط بكلاس، مش دايم: mask دايم كان بيخفّف آخر شريحة حتى بعد الوصول لآخر الشريط.
    expect(bar).toContain(".st-deptbar-in.has-more{");
    expect(bar).toContain("mask-image:linear-gradient(to left, #000 calc(100% - 24px), transparent 100%)");
    // والكلاس بيتحسب من السكرول نفسه.
    expect(bar).toContain("scrollWidth-el.clientWidth");
    expect(bar).toContain("classList.toggle('has-more'");
    expect(bar).toContain("addEventListener('scroll'");
  });
});
