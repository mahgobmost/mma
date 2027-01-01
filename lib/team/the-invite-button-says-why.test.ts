// الحارس: كل حالة بيقف فيها زرار الدعوة ليها سبب مكتوب، والسبب مش مربوط بمحاولة مستحيلة.
import { describe, expect, it } from "vitest";
import { inviteButtonState } from "./invite-button";

const base = { email: "", busy: false, roleLoading: false, canManage: true, roleWhy: "", attempted: false };

describe("the invite button", () => {
  it("is disabled with an empty email, and says so before anyone tries", () => {
    const state = inviteButtonState(base);
    expect(state.disabled).toBe(true);
    expect(state.why).toContain("اكتب إيميل");
    // السبب الثابت مش محتاج محاولة — الزرار المقفول مابيتضغطش أصلًا.
    expect(state.error).toBe("");
  });

  it("the red validation is the attempt's, not the standing reason", () => {
    expect(inviteButtonState({ ...base, attempted: true }).error).toContain("اكتب إيميل");
  });

  it("says the permission reason when the role cannot invite", () => {
    const state = inviteButtonState({ ...base, email: "a@b.com", canManage: false, roleWhy: "الدور ده مابيدعيش" });
    expect(state.disabled).toBe(true);
    expect(state.why).toBe("الدور ده مابيدعيش");
  });

  it("is live with an email and a managing role", () => {
    const state = inviteButtonState({ ...base, email: "a@b.com" });
    expect(state.disabled).toBe(false);
    expect(state.why).toBe("");
  });
});
