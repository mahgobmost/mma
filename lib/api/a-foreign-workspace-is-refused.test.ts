// مقاس على اللايف: `GET /api/reports/sales?workspace=<مساحة الحساب مش عضو فيها>` رجّع 200 بمساحة تانية،
// والرد قال `source: "requested"`. يعني الشاشة قالت «المساحة اللي طلبتها» وهي بتعرض أرقام مساحة تالتة.
// الحارس ده بيقيس الحل نفسه على الخمسة راوتس: غريب = 403، بتاعي = 200 بنفس المعرّف.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveReportWorkspace } from "./report-workspace";

const root = process.cwd();
const MINE = "11111111-1111-1111-1111-111111111111";
const ALSO_MINE = "22222222-2222-2222-2222-222222222222";
const FOREIGN = "33333333-3333-3333-3333-333333333333";
const memberships = [
  { workspaceId: MINE, role: "owner" },
  { workspaceId: ALSO_MINE, role: "viewer" },
];

describe("تقرير على مساحة مش بتاعتك بيترفض", () => {
  it("معرّف مش من مساحات المتصل = 403، ومفيش أي مساحة بديلة", () => {
    const out = resolveReportWorkspace({ asked: FOREIGN, memberships, fallbackId: MINE });
    expect(out.ok).toBe(false);
    if (out.ok) throw new Error("unreachable");
    expect(out.status).toBe(403);
    expect(out.message).toContain("مش من مساحاتك");
  });

  it("مساحته هو = نفس المعرّف، ومصدره «requested»", () => {
    const out = resolveReportWorkspace({ asked: ALSO_MINE, memberships, fallbackId: MINE });
    expect(out).toEqual({ ok: true, id: ALSO_MINE, source: "requested" });
  });

  it("مفيش مساحة مطلوبة = الافتراضية، ومصدرها «default»", () => {
    const out = resolveReportWorkspace({ asked: null, memberships, fallbackId: MINE });
    expect(out).toEqual({ ok: true, id: MINE, source: "default" });
  });

  it("مفيش مساحة خالص = رفض بالاسم مش تقرير فاضي", () => {
    const out = resolveReportWorkspace({ asked: null, memberships: [], fallbackId: null });
    expect(out.ok).toBe(false);
    if (out.ok) throw new Error("unreachable");
    expect(out.code).toBe("no_workspace");
  });

  for (const file of [
    "app/api/reports/sales/route.ts",
    "app/api/reports/reconciliation/route.ts",
    "app/api/reports/inventory/route.ts",
  ]) {
    it(`${file}: بيمر على الدالة الواحدة، ومفيش استبدال صامت`, () => {
      const source = readFileSync(join(root, file), "utf8");
      expect(source).toContain("resolveReportWorkspace({");
      expect(source).toMatch(/if \(!resolved\.ok\) return fail\(resolved\.status, resolved\.code, resolved\.message\)/);
      // مفيش مسار بياخد المساحة من الريكوست على طول.
      expect(source).not.toMatch(/\{ id: asked/);
    });
  }

  for (const file of [
    "app/api/reports/sales/route.ts",
    "app/api/reports/reconciliation/route.ts",
    "app/api/reports/inventory/route.ts",
  ]) {
    it(`${file}: الرد بيقول الأرقام دي لمين`, () => {
      const source = readFileSync(join(root, file), "utf8");
      // نفس الشكل في التلاتة: id + source. بدونه مفيش طريقة تعرف أرقام ده لمين.
      expect(source).toMatch(/workspace: \{ id: \w+(?:\.id)?, source: (?:workspaceSource|resolved\.source) \}/);
    });
  }

  it("/bi مابياخدش مساحة من الريكوست خالص", () => {
    const bi = readFileSync(join(root, "app/bi/page.tsx"), "utf8");
    expect(bi).not.toContain('searchParams.get("workspace")');
    expect(bi).toContain("activeWorkspaceId(");
  });
});
