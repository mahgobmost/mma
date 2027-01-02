// «صفر» مش إجابة على سؤال الصلاحية.
//
// العطل المقيس (لفة التجارب، `12fbf74b`): المشاهد على مساحة فيها ٤٠ عميل و٦٥ أوردر قرا «مفيش عملاء لسه»
// و«مفيش طلبات سابقة». الصفر ده كدب: البيانات موجودة، اللي مش موجود الصلاحية. القاعدة: الصفر بيتقال بس
// لما نكون عارفين إن اللي بيقرا عضو، والمساحة فاضية فعلًا.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { emptyAnswer } from "./empty-state";

describe("الصفر مقابل «مش من حقك»", () => {
  it("مش عضو → «مش من حقك»، ومفيش كلمة «مفيش» في النص", () => {
    const answer = emptyAnswer({ status: "no_rows", count: 0, noun: "عملاء" });
    expect(answer.kind).toBe("forbidden");
    expect(answer.text).toContain("مش من حقك");
    expect(answer.text).not.toContain("مفيش");
  });

  it("مقدرناش نقرا الدور أو الجلسة خلصت → حجب، مش صفر", () => {
    for (const status of ["error", "no_session", "no_workspace"] as const) {
      expect(emptyAnswer({ status, count: 0, noun: "عملاء" }).kind).toBe("forbidden");
    }
  });

  it("لسه بنتأكد → «بنتأكد»، مش صفر", () => {
    const answer = emptyAnswer({ status: "loading", count: 0, noun: "عملاء" });
    expect(answer.kind).toBe("unknown");
    expect(answer.text).toContain("بنتأكد");
  });

  it("عضو والمساحة فاضية → «مفيش … لسه»", () => {
    const answer = emptyAnswer({ status: "ready", role: "viewer", count: 0, noun: "عملاء" });
    expect(answer.kind).toBe("empty");
    expect(answer.text).toContain("مفيش عملاء لسه");
  });

  it("فيه صفوف → مفيش رسالة خالص", () => {
    expect(emptyAnswer({ status: "ready", role: "viewer", count: 40, noun: "عملاء" }).kind).toBe("none");
    // وحتى لو الدور مش معروف: الصفوف اللي على الشاشة مش محتاجة إذن.
    expect(emptyAnswer({ status: "no_rows", count: 40, noun: "عملاء" }).kind).toBe("none");
  });

  it("شاشة العملاء بتمرق من الحكم ده، والدور متقرا على نفس المساحة اللي بتقرا منها", () => {
    const page = readFileSync(join(process.cwd(), "app/customers/page.tsx"), "utf8");
    expect(page).toContain("emptyAnswer({ status: roleStatus, role, count: customers.length, noun: \"عملاء\" })");
    // الدور على `workspaceId` اللي الشاشة جابته من `activeWorkspaceId` — مش على حساب المستخدم.
    expect(page).toContain("useTeamRole(workspaceId)");
    expect(page).toContain("setWorkspaceId(workspace.id)");
    // والقايمة الفاضية مابقتش تقول «مفيش» على طول: بتمر على الحكم.
    expect(page).not.toMatch(/\{state === "ready" && !customers\.length \? \(\s*<EmptyState/);
  });
});
