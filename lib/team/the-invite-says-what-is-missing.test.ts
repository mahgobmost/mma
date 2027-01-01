// «اعملي دعوة» بإيميل فاضي: صفر رسائل والصفحة ماتتغيرش. و«انسخي اللينك» مابتقولش إنها نسخت.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ui = readFileSync(join(process.cwd(), "components/team-invites.tsx"), "utf8");

describe("دعوة الفريق بتتكلم", () => {
  it("الإيميل الفاضي ليه سبب مكتوب على الشاشة", () => {
    expect(ui).toContain("اكتب إيميل عشان الزرار يبعت الدعوة");
  });

  it("والنسخ بيتأكد جنب الزرار نفسه", () => {
    expect(ui).toContain("copiedInviteId");
    expect(ui).toContain("اتنسخ ✓");
  });
});
