// رن على براند برين ناقص مايبدأش.
//
// اتقاس على الحي: ٣ حقول من ٩٦، والرن بيمشي ٢٠ مرحلة على التلاتة، فالمخرج ضعيف والبوابات بتقيس ضعف
// المدخل كأنه ضعف موديل. الرفض قبل البدء أرحم من تسع مراحل وموت — وبيقول العدد والناقص بالاسم.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BRAIN_MIN_RATIO, brainReadiness } from "@/lib/runs/brain-readiness";

const root = process.cwd();
const route = readFileSync(join(root, "app/api/runs/route.ts"), "utf8");

describe("بوابة المدخل", () => {
  it("٣ من ٩٦ = مرفوض، والرسالة بتقول العدد والناقص", () => {
    const verdict = brainReadiness({ filled: 3, total: 96, missingLabels: ["اسم البراند", "الجمهور"] });
    expect(verdict.ok).toBe(false);
    if (verdict.ok) return;
    expect(verdict.code).toBe("brain_too_thin");
    expect(verdict.missing).toBe(93);
    expect(verdict.message).toContain("3");
    expect(verdict.message).toContain("96");
    expect(verdict.message).toContain("93");
  });

  it("فاضي تمامًا: رفضه باسمه", () => {
    const verdict = brainReadiness({ filled: 0, total: 96 });
    expect(verdict.ok).toBe(false);
    if (!verdict.ok) expect(verdict.code).toBe("brain_empty");
  });

  it("براند برين مليان: بيعدّي", () => {
    const verdict = brainReadiness({ filled: 96, total: 96 });
    expect(verdict.ok).toBe(true);
  });

  it("الحد ربع الحقول، ومكتوب في مكان واحد", () => {
    expect(BRAIN_MIN_RATIO).toBeGreaterThan(0);
    const needed = Math.ceil(96 * BRAIN_MIN_RATIO);
    expect(brainReadiness({ filled: needed, total: 96 }).ok).toBe(true);
    expect(brainReadiness({ filled: needed - 1, total: 96 }).ok).toBe(false);
  });

  it("قاعدة بلا تعريفات مابترفضش مشروع", () => {
    expect(brainReadiness({ filled: 4, total: 0 }).ok).toBe(true);
  });

  it("الراوت بيستعمل البوابة قبل ما يسجّل الرن", () => {
    expect(route).toContain("brainReadiness(");
    const gate = route.indexOf("brainReadiness(");
    const create = route.indexOf('.insert({ workspace_id: row.workspace_id, organization_id: row.organization_id, project_id: projectId, mode: "full", status: "queued"');
    expect(gate).toBeGreaterThan(-1);
    if (create > -1) expect(gate).toBeLessThan(create);
  });
});
