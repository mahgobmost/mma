// «سجّلي» في المخزون: ضغطة واحدة بترسل نداءين، وخانة فاضية مايقولش ليه.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/inventory/page.tsx"), "utf8");

describe("تعديل المخزون", () => {
  it("قفل أثناء الطلب: مفيش إرسال مزدوج", () => {
    expect(page).toContain("inFlight.current");
    expect(page).toMatch(/if \(inFlight\.current\) return;/);
  });

  it("خانة الفرق الفاضية بتتعلم وبتقول السبب جانبها", () => {
    expect(page).toContain("setDeltaError");
    expect(page).toMatch(/invalid=\{Boolean\(deltaError\)\}/);
    expect(page).toContain("<ErrorLine>{deltaError}</ErrorLine>");
  });
});
