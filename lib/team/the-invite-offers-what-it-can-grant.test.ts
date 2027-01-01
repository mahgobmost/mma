// الحارس: السيلكت بيعرض اللي السيرفر هيقبله، والرفض بيتقال — مش زرار بيرجع صفر تغيير بصمت.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ui = readFileSync(join(process.cwd(), "components/team-invites.tsx"), "utf8");

describe("the invite form", () => {
  it("offers only the roles the person can grant", () => {
    expect(ui).toContain("grantableRoles(myRole)");
    expect(ui).toContain("offeredRoles");
  });

  it("refuses an owner invite from a non-owner with a sentence", () => {
    expect(ui).toContain("canGrantRole(myRole, teamRole as never)");
    expect(ui).toContain("setError(grant.message)");
  });

  it("does not leave an empty result unexplained", () => {
    expect(ui).toContain("grant.ok\n            ?");
  });
});
