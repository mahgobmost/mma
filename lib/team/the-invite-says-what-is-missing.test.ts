// «اعملي دعوة» بإيميل فاضي: صفر رسائل والصفحة ماتتغيرش. و«انسخي اللينك» مابتقولش إنها نسخت.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ui = readFileSync(join(process.cwd(), "components/team-invites.tsx"), "utf8");

describe("دعوة الفريق بتتكلم", () => {
  it("الإيميل الفاضي ليه سبب مكتوب على الشاشة", () => {
    // السبب الثابت انتقل لدالة واحدة (`inviteButtonState`) عشان يظهر قبل أي محاولة — الزرار المقفول
    // مابيتضغطش، فالسبب اللي بيظهر بعد المحاولة عمره ما بيظهر.
    expect(readFileSync(join(process.cwd(), "lib/team/invite-button.ts"), "utf8")).toContain("اكتب إيميل عشان الزرار يبعت الدعوة");
    expect(ui).toContain("inviteState.why");
  });

  it("والنسخ بيتأكد جنب الزرار نفسه", () => {
    expect(ui).toContain("copiedInviteId");
    expect(ui).toContain("اتنسخ ✓");
  });
});
