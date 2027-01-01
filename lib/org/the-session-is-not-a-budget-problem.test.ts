// الحارس: توكن منتهي بيطلع «الجلسة انتهت» (401)، مش «مقدرناش نقرا سقف الميزانية» (500).
//
// العطل اللي بيحرسه: `organization_quota_left` رد `PGRST303 JWT expired`، والكود خد أي خطأ كفشل قراية
// ميزانية — فالشاشة تقول للمستخدم إن المنتج مش قادر يقرا سقفه، والحل الحقيقي إنه يسجّل دخول تاني.
import { describe, expect, it } from "vitest";
import { isSessionFailure, readAllowance, refusalStatus } from "./quota";

function reader(left: { data: unknown; error: unknown }, org: { data: unknown; error: unknown }) {
  return {
    rpc: async () => left,
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => org }) }) }),
  } as never;
}

describe("الجلسة مش مشكلة ميزانية", () => {
  it("an expired token is a session answer, not a budget answer", async () => {
    const allowance = await readAllowance(
      reader({ data: null, error: { code: "PGRST303", message: "JWT expired" } }, { data: { id: "org-1" }, error: null }),
      "org-1",
    );
    expect(allowance.state).toBe("refused");
    if (allowance.state !== "refused") return;
    expect(allowance.code).toBe("session_expired");
    expect(allowance.message).toContain("الجلسة");
    expect(allowance.message).not.toContain("ميزانية");
  });

  it("a real read failure still says the budget could not be read", async () => {
    const allowance = await readAllowance(
      reader({ data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } }, { data: { id: "org-1" }, error: null }),
      "org-1",
    );
    expect(allowance.state).toBe("refused");
    if (allowance.state !== "refused") return;
    expect(allowance.code).toBe("budget_read_failed");
  });

  it("no ceiling is still no ceiling: null from the function with a readable org", async () => {
    const allowance = await readAllowance(reader({ data: null, error: null }, { data: { id: "org-1" }, error: null }), "org-1");
    expect(allowance.state).toBe("known");
  });

  it("a spent-out plan whose cap is zero is not a read failure either", async () => {
    const allowance = await readAllowance(reader({ data: 0, error: null }, { data: { id: "org-1" }, error: null }), "org-1");
    expect(allowance.state).toBe("known");
  });

  it("maps the refusal to the status the caller needs", () => {
    expect(refusalStatus("session_expired")).toBe(401);
    expect(refusalStatus("budget_read_failed")).toBe(500);
  });

  it("recognises the token failures the gateway actually returns", () => {
    for (const error of [{ code: "PGRST301" }, { code: "PGRST302" }, { code: "PGRST303", message: "JWT expired" }, { status: 401 }, { message: "invalid JWT" }]) {
      expect(isSessionFailure(error)).toBe(true);
    }
    expect(isSessionFailure({ code: "42501" })).toBe(false);
    expect(isSessionFailure(null)).toBe(false);
  });
});
