// الحارس: تغيير الحالة أو التحصيل بيسيب سطر تدقيق فيه مين وامتى وقد إيه.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const route = readFileSync("app/api/orders/status/route.ts", "utf8");

describe("سجل التدقيق في مسار الأوردر", () => {
  it("بيكتب صف في audit_log بعد الكتابة", () => {
    expect(route).toContain('from("audit_log")');
    expect(route).toContain("auditRow(");
  });
  it("السطر بيحمل الفاعل والمساحة وقبل/بعد", () => {
    expect(route).toContain("actorId:");
    expect(route).toContain("workspaceId: current.workspace_id");
    expect(route).toContain("before:");
    expect(route).toContain("after: patch");
  });
  it("فشل السطر بيتسجل، مابيسكتش", () => {
    expect(route).toMatch(/audited\.error[\s\S]{0,120}console\.error/);
  });
  it("الحركة نفسها مابتقعش لو السطر فشل (السجل مش شرط للشغل)", () => {
    // مفيش `return` جوه فرع فشل السطر: الحركة تمت خلاص.
    const line = route.split("\n").find((row) => row.includes("audited.error")) ?? "";
    expect(line).toContain("console.error");
    expect(line).not.toContain("return");
  });
});
