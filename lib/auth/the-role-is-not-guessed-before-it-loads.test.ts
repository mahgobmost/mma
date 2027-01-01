// مالك جديد فتح `/orders` لأول مرة فشاف «دورك مشاهد — قراءة بس».
//
// الحالة الابتدائية كانت بتقول «مفيش متجر ⇒ مشاهد»، ومعرّف المتجر بيوصل بعد أول رسم بكرة — فالشاشة
// كانت بتحكم على حساب لسه ما اتسألش عنه. «لسه مش عارف» إجابة لوحدها، ومش «لأ». الحارس ده بيثبت إن
// الحالة الابتدائية «بنتأكد»، وإن جملة «مشاهد» ماتتقالش قبل ما الدور يبقى معروف فعلاً.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHECKING, checkingState, initialRoleState, noWorkspaceState } from "./role";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الدور مايتخمّنش قبل ما يوصل", () => {
  it("الحالة الابتدائية «بنتأكد»، مش «مشاهد»", () => {
    expect(initialRoleState()).toEqual(checkingState());
    expect(initialRoleState().loading).toBe(true);
    expect(initialRoleState().role).toBeNull();
    expect(initialRoleState().message).toBe(CHECKING);
  });

  it("والهوك بيبدأ بيها مهما كان معرّف المتجر", () => {
    const role = read("lib/auth/role.ts");
    expect(role).toContain("useState<RoleState>(() => initialRoleState())");
    expect(role).not.toContain("workspaceId ? checkingState() : noWorkspaceState()");
  });

  it("«مفيش متجر» بتيجي بعد مهلة، مش في أول رسم", () => {
    const role = read("lib/auth/role.ts");
    const branch = role.slice(role.indexOf("if (!workspaceId) {"), role.indexOf("if (!workspaceId) {") + 400);
    expect(branch).toContain("setState(checkingState())");
    expect(branch).toContain("setTimeout(() => setState(noWorkspaceState()), SESSION_WAIT_MS)");
    expect(noWorkspaceState().status).toBe("no_workspace");
  });

  it("وشاشة الأوردرات ماتقولش «مشاهد» غير لما الدور يبقى معروف", () => {
    const orders = read("app/orders/page.tsx");
    // الجملة موجودة مرة واحدة، وجوه شرط `roleStatus === "ready"`.
    expect(orders.split('"دورك مشاهد — قراءة بس').length - 1).toBe(1);
    expect(orders).toContain('roleStatus === "ready" ? "دورك مشاهد — قراءة بس');
    // والتلميحات على الأزرار المقفولة بتقول «بنتأكد» وهي بتتأكد.
    expect(orders).not.toContain('roleWhy ?? "دورك مشاهد — قراءة بس"');
    expect(orders).toContain("roleWhy ?? CHECKING");
  });
});
