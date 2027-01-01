// الحارس: «اعتمد الخطة» مايسيبش المشروع بلا خطة معتمدة.
//
// العطل اللي بيحرسه: الخطة القديمة كانت بتتحوّل مسودة قبل كتابة الجديدة، والكتابة الجديدة بترجع
// صفر صفوف بلا خطأ (RLS) — فالمشروع يفضل بلا خطة معتمدة، و`/api/runs` يرد `no_approved_plan`
// والجدول فيه صفوف. الحارس بيشغّل الترتيب فعلًا على خطوات مزيّفة، مش بيدوّر على نص في الملف.
import { describe, expect, it, vi } from "vitest";
import { approvePlan } from "./approve";

type Row = { id: string };

function steps(options: {
  demoted?: string[];
  demoteError?: string;
  insertError?: string;
  insertRow?: Row | null;
  restoreError?: string;
}) {
  const restore = vi.fn(async () => ({ error: options.restoreError ?? null }));
  return {
    restore,
    demotePrevious: vi.fn(async () => ({ error: options.demoteError ?? null, demoted: options.demoted ?? [] })),
    insert: vi.fn(async () => ({ error: options.insertError ?? null, row: options.insertRow ?? null })),
  };
}

describe("approvePlan", () => {
  it("writes the new approved plan and leaves the old ones alone when it works", async () => {
    const fake = steps({ demoted: ["old-1"], insertRow: { id: "new-1" } });
    const outcome = await approvePlan(fake);
    expect(outcome).toEqual({ ok: true, row: { id: "new-1" } });
    expect(fake.restore).not.toHaveBeenCalled();
  });

  it("puts the previous approved plan back when the new write is refused", async () => {
    const fake = steps({ demoted: ["old-1"], insertError: "الصلاحية مش سامحة بالكتابة." });
    const outcome = await approvePlan(fake);
    expect(fake.restore).toHaveBeenCalledWith(["old-1"]);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.restored).toBe(true);
    expect(outcome.error).toContain("رجعت");
  });

  it("treats a write that returns no row as a refusal, not as success", async () => {
    const fake = steps({ demoted: ["old-1"], insertRow: null });
    const outcome = await approvePlan(fake);
    expect(fake.restore).toHaveBeenCalledWith(["old-1"]);
    expect(outcome.ok).toBe(false);
  });

  it("says the project is left with no approved plan when the restore fails too", async () => {
    const fake = steps({ demoted: ["old-1"], insertRow: null, restoreError: "مقدرناش نكتب." });
    const outcome = await approvePlan(fake);
    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.restored).toBe(false);
    expect(outcome.error).toContain("بلا خطة معتمدة");
  });

  it("stops before writing when the demote itself fails", async () => {
    const fake = steps({ demoteError: "مقدرناش نقرا الخطة." });
    const outcome = await approvePlan(fake);
    expect(fake.insert).not.toHaveBeenCalled();
    expect(outcome.ok).toBe(false);
  });

  it("restores every approved row it demoted, not only the last one", async () => {
    const fake = steps({ demoted: ["a", "b"], insertRow: null });
    await approvePlan(fake);
    expect(fake.restore).toHaveBeenCalledWith(["a", "b"]);
  });
});
