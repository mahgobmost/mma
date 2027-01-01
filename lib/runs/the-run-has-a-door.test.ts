// The product named five steps — project, brain, plan, run, outputs — and had no door for the fourth.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("التشغيل بقى له باب واحد", () => {
  const route = read("app/api/runs/route.ts");

  it("بيسجّل الرن والمراحل وينادي المحرّك الموجود", () => {
    expect(route).toContain('from("runs")');
    expect(route).toContain('from("run_stages")');
    expect(route).toContain("executeStage(");
  });

  it("بيرفض بسبب مسمّى، مش 500", () => {
    for (const code of ["no_approved_plan", "run_in_progress", "agents_missing", "not_authenticated"]) {
      expect(route).toContain(code);
    }
    // رفض البراند برين انتقل لمكان واحد (`lib/runs/brain-readiness.ts`) عشان يتقاس ويتظبط من مكان
    // واحد — والراوت لازم يفضل بينادي عليه، والكودين الاتنين لسه مسمّيين.
    expect(route).toContain("brainReadiness(");
    const readiness = read("lib/runs/brain-readiness.ts");
    for (const code of ["brain_empty", "brain_too_thin"]) expect(readiness).toContain(code);
  });

  it("بيمرّر تصريح الصرف ويسجّل الاستهلاك من نفس نقطة النداء", () => {
    expect(route).toContain("issueSpendPermit(");
    expect(route).toContain("record: (usage) => recordUsage(");
    const execute = read("lib/runs/execute.ts");
    expect(execute).toContain("record: deps.record");
  });

  it("الرن مايفضلش «شغال» للأبد: الفشل بيتكتب بسبب", () => {
    expect(route).toContain('status: "failed"');
    expect(route).toContain('status: "done"');
  });

  it("والزرار موجود في الشاشتين اللي بيطلبوا تشغيل", () => {
    for (const screen of ["app/plan/page.tsx", "app/report/page.tsx"]) {
      expect(read(screen), screen).toContain("<StartRun projectId={projectId}");
    }
  });
});
