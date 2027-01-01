// الحارس: التاجر يقدر يكتب أول سطر بيشوفه العميل.
//
// العيب المقيس: لوحة التخصيص فيها ٣١٨ حقل كلهم ألوان/خطوط/تخطيط، ومفيش حقل نص واحد — فكل متجر بيقول
// «اتفرج على اللي في المتجر، واختار اللي يعجبك» وشريط إعلان من عندنا. الحارس بيفشل لو الحقول اتشالت من
// المخطط، أو لو الصفحة مابقتش بتقرا النص المكتوب، أو لو الفاضي مابقاش بيرجع للافتراضي.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COPY_DEFAULTS, storeCopy } from "@/lib/store/copy";
import schema from "@/lib/theme/theme-schema.json";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("نصوص المتجر بتاعة التاجر", () => {
  const fields = (schema.layers.schema as Array<{ _key?: string; group?: string }>).filter((field) => field._key?.startsWith("copy."));

  it("الحقول في المخطط بمجموعاتها", () => {
    const keys = fields.map((field) => field._key);
    expect(keys).toContain("copy.heroTitle");
    expect(keys).toContain("copy.heroLine");
    expect(keys).toContain("copy.announce");
    expect(new Set(fields.map((field) => field.group))).toContain("نصوص الهيرو");
  });

  it("الفاضي = مفيش كلام من التاجر، والافتراضي بيشتغل", () => {
    expect(storeCopy({ "copy.heroTitle": "   " }).heroTitle).toBeNull();
    expect(storeCopy(null)).toEqual(COPY_DEFAULTS);
  });

  it("النص المكتوب بيرجع زي ما هو، والطويل بيتقص", () => {
    expect(storeCopy({ "copy.heroTitle": " شنط جلد طبيعي " }).heroTitle).toBe("شنط جلد طبيعي");
    expect(storeCopy({ "copy.heroLine": "ا".repeat(400) }).heroLine?.length).toBe(160);
  });

  it("الصفحة بتقرا النص قبل نص الصفحة القديم وقبل الافتراضي", () => {
    const page = read("app/s/[slug]/page.tsx");
    expect(page).toContain("storeCopy(storedOverrides");
    expect(page).toContain("copy.heroTitle ?? heroWritten.headline ?? brand");
    expect(page).toContain("copy.heroLine ?? heroWritten.line");
  });

  it("شريط الإعلان بياخد النص المكتوب", () => {
    const header = read("components/store/header-client.tsx");
    expect(header).toContain("{announce ?? announcementLine(returnsDays)}");
    expect(read("app/s/[slug]/page.tsx")).toContain("announce={copy.announce}");
  });
});
