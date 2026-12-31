import { describe, expect, it } from "vitest";
import { checkInvite, type InviteContext } from "./invite-check";

const empty: InviteContext = { selfEmail: "owner@shop.com", members: [], pending: [] };

describe("دعوة عضو جديد", () => {
  it("«abc» مش إيميل ومش بتتعمل ليها دعوة", () => {
    const check = checkInvite("abc", empty);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.code).toBe("not_email");
      expect(check.message).toContain("name@example.com");
    }
  });

  it("«not a domain» و«a@b» مرفوضين", () => {
    expect(checkInvite("not a domain", empty).ok).toBe(false);
    expect(checkInvite("a@b", empty).ok).toBe(false);
    expect(checkInvite("a@b..com", empty).ok).toBe(false);
  });

  it("إيميلك إنت مرفوض", () => {
    const check = checkInvite("Owner@Shop.com", empty);
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.code).toBe("self");
  });

  it("عضو موجود مرفوض", () => {
    const check = checkInvite("sara@shop.com", { ...empty, members: [{ email: "Sara@Shop.com" }] });
    expect(check.ok).toBe(false);
    if (!check.ok) expect(check.code).toBe("member");
  });

  it("دعوة مفتوحة لنفس الإيميل مرفوضة برسالة فيها مكان اللينك", () => {
    const check = checkInvite("sara@shop.com", { ...empty, pending: [{ email: "sara@shop.com" }] });
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.code).toBe("pending");
      expect(check.message).toContain("تحت");
    }
  });

  it("إيميل سليم بيتبعت مصغّر ومن غير مسافات", () => {
    const check = checkInvite("  Sara@Shop.COM  ", empty);
    expect(check.ok).toBe(true);
    if (check.ok) expect(check.email).toBe("sara@shop.com");
  });
});
