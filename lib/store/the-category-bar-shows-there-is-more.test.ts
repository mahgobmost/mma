import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const bar = readFileSync("components/store/dept-bar.tsx", "utf8");

describe("شريط الفئات على الموبايل", () => {
  it("بيسحب أفقيًا وبيعطي إشارة إن فيه المزيد", () => {
    expect(bar).toContain("overflow-x:auto");
    // التدرّج على الحافة: ٢٤px، والاتجاه من الشمال لأن الصفحة RTL.
    expect(bar).toContain("mask-image:linear-gradient(to left, #000 calc(100% - 24px), transparent 100%)");
    expect(bar).toContain("-webkit-mask-image");
  });
});
