// صفحة مؤرشفة كانت لسه بترد 200 بالـHTML المحفوظ: التاجر أرشفتها وفاكر إنها اتقفلت، والزائر لسه
// بيوصلها من اللينك القديم. المؤرشف = مش منشور، والرد 404 بيقول السبب.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const route = readFileSync(join(process.cwd(), "app/l/[id]/route.ts"), "utf8");

describe("الصفحة المؤرشفة", () => {
  it("بتتقري مع archived_at وبتترفض بـ404", () => {
    expect(route).toContain("archived_at");
    expect(route).toMatch(/if \(row\.archived_at\) \{[\s\S]{0,220}status: 404/);
  });
  it("قاعدة من غير العمود ماتكسرش الصفحة", () => {
    expect(route).toMatch(/readOnce\(false\)/);
  });
});
