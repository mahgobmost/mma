// منطق الاستئناف كان في الراوت ومفيش زرار بيوصله: تشغيل وقف على الكوتة بيقعد `paused_approval` للأبد.
// الاستئناف من غير زرار = كود مدفون.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("زرار الاستئناف", () => {
  it("فيه راوت بيقول هل فيه تشغيل موقوف", () => {
    const route = read("app/api/runs/state/route.ts");
    expect(route).toContain('eq("status", "paused_approval")');
    // المشروع بيتقرا بجلسة صاحبه، وسجل التشغيل بحساب الخدمة.
    expect(route).toContain('from("projects")');
    expect(route).toContain("runWriter()");
  });

  it("والزرار بيغيّر اسمه على أساسه", () => {
    const button = read("components/start-run.tsx");
    expect(button).toContain("/api/runs/state?projectId=");
    // اسم الزرار اتنقل لدالة واحدة (`runButtonState`) عشان الحالة الحية والاستئناف مايختلفوش.
    expect(read("lib/runs/button-state.ts")).toContain("استئناف من المرحلة");
    expect(button).toContain("الاستئناف بيكمّل من اللي بعده، مش من الأول");
  });

  it("والزرار في الشاشتين اللي بيطلبوا تشغيل", () => {
    for (const screen of ["app/plan/page.tsx", "app/report/page.tsx"]) {
      expect(read(screen), screen).toContain("<StartRun projectId={projectId}");
    }
  });
});
