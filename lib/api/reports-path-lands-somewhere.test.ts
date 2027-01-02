// `/reports` كان مجلد تقارير من غير راوت، ففتحه ٤٠٤ — واللينك بيتكتب بالإيد في المحادثات.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("مسار التقارير", () => {
  it("`/reports` بيحوّل على `/report`", () => {
    const page = readFileSync(join(process.cwd(), "app/reports/page.tsx"), "utf8");
    expect(page).toContain('redirect("/report")');
  });

  it("والتقرير الرئيسي موجود فعلًا", () => {
    expect(readFileSync(join(process.cwd(), "app/report/page.tsx"), "utf8").length).toBeGreaterThan(100);
  });
});
