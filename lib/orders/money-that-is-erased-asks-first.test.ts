// الحارس: إرجاع التحصيل بيسأل قبل ما يمسح — زي التسجيل، وأشد لأنه بيمسح.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const page = readFileSync(join(process.cwd(), "app/orders/[id]/page.tsx"), "utf8");

describe("إرجاع التحصيل", () => {
  it("does not call undoCollected from the click itself", () => {
    const button = page.slice(page.indexOf("التحصيل اتسجل بالغلط — ارجعه") - 400, page.indexOf("التحصيل اتسجل بالغلط — ارجعه"));
    expect(button).toContain("setConfirmUndo(true)");
    expect(button).not.toContain("void undoCollected()");
  });

  it("says what the erasing costs before it happens", () => {
    expect(page).toMatch(/title="إرجاع التحصيل"[\s\S]{0,300}هيخرج من أرقام التحصيل/);
  });

  it("only erases after the confirmation's own button", () => {
    expect(page).toMatch(/confirmLabel="أيوه، ارجعه"[\s\S]{0,200}void undoCollected\(\)/);
  });
});
