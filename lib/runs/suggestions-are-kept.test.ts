// الاقتراح اللي بيرجع في الرد بس بيضيع مع أول تحديث للصفحة. الصفوف بتتحفظ في `brain_suggestions` (0288).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { confidencePercent, suggestionRow } from "./suggestions";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الاقتراحات بتتحفظ", () => {
  it("الراوت بيكتبها في الجدول ويقول لو ماتحفظتش", () => {
    const route = read("app/api/runs/route.ts");
    expect(route).toContain('from("brain_suggestions")');
    expect(route).toContain("suggestionsSaved");
  });

  it("والثقة نسبة مئوية ٠…١٠٠ مش درجة ٠…١٠", () => {
    expect(confidencePercent(80)).toBe(80);
    expect(confidencePercent("80%")).toBe(80);
    expect(confidencePercent(0.8)).toBe(80);
    expect(confidencePercent(140)).toBeNull();
    expect(confidencePercent(-1)).toBeNull();
    expect(confidencePercent(null)).toBeNull();
  });

  it("واسم الحقل بالعربي من الكتالوج", () => {
    const row = suggestionRow({ field: "company.brand_name", current: "", proposed: "XT Stores", why: "من المرحلة ٣" });
    expect(row.field_key).toBe("company.brand_name");
    expect(row.field_label_ar).not.toBe("company.brand_name");
    expect(row.current_value).toBeNull();
    expect(row.source_note).toBe("من المرحلة ٣");
  });
});
