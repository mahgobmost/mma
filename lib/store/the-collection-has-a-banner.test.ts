// الحارس: بانر المجموعة ٢٤٠/١٦٠px بطبقة ٣٥٪ وعنوان أبيض، وصورته من المجموعة نفسها.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(join(process.cwd(), "app/s/[slug]/collection/[name]/page.tsx"), "utf8");

describe("بانر المجموعة", () => {
  it("الارتفاع ٢٤٠ ديسكتوب / ١٦٠ موبايل", () => {
    expect(page).toContain("clamp(160px, 18vw, 240px)");
  });

  it("طبقة ٣٥٪ والعنوان أبيض", () => {
    expect(page).toContain("rgba(30,42,90,.35)");
    expect(page).toContain('color: "#fff"');
  });

  it("الصورة من المجموعة نفسها، ومجموعة بلا صورة مابتخترعش واحدة", () => {
    expect(page).toContain("rows.find((row) => Boolean(row.image_url))?.image_url ?? null");
    expect(page).toContain("cover ? (");
  });
});
