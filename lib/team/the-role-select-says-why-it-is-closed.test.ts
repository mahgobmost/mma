// الحارس: سيلكت الدور مايرجعش لوحده بلا كلمة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const members = readFileSync(join(process.cwd(), "components/workspace-members.tsx"), "utf8");
const page = readFileSync(join(process.cwd(), "app/team/page.tsx"), "utf8");

describe("changing a member's role", () => {
  it("closes the select for anyone who cannot change it, with the reason on screen", () => {
    expect(members).toContain("disabled={!canManage}");
    expect(members).toContain("تغيير الأدوار للمالك بس");
  });

  it("still says something if a change slips through", () => {
    expect(members).toContain("مش من حقك تغيّر الأدوار");
  });

  it("does not tell the owner the edit is unavailable", () => {
    expect(page).not.toContain("التعديل من هنا لسه مش متاح");
  });
});
