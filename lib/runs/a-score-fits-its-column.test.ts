// `run_stages.score` هو `numeric(3,1) check (score between 0 and 10)`، والمحكّم بيرجّع نسبة 0–100.
// فكل مرحلة «خلصت» كانت بتكتب 85 في عمود بيقبل 10، والقاعدة ترفض الصف كله —
// `violates check constraint "run_stages_score_check"` — والتشغيل يموت عند أول وكيل.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stageScore } from "./scoring";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("الدرجة على مقياس العمود", () => {
  it("النسبة بتتحول لعُشر، والقص عند الحدين", () => {
    expect(stageScore(85)).toBe(8.5);
    expect(stageScore(100)).toBe(10);
    expect(stageScore(0)).toBe(0);
    expect(stageScore(120)).toBe(10);
    expect(stageScore(-5)).toBe(0);
    expect(stageScore(7.34)).toBe(0.7);
  });

  it("والغائب بيبقى null، مش صفر", () => {
    expect(stageScore(null)).toBeNull();
    expect(stageScore(undefined)).toBeNull();
    expect(stageScore(Number.NaN)).toBeNull();
  });

  it("والراوت بيكتب الدرجة بالدالة، مش بالنسبة", () => {
    const route = read("app/api/runs/route.ts");
    expect(route).not.toContain("score: result.judge?.percent");
    // والدرجة بتمر على المحتوى كمان: مخرج «مفيش بيانات» مايتحسبش نجاح (شوف `a-tag-that-tells-the-truth`).
    expect(route).toContain("stageScore(result.judge?.percent, output)");
  });

  it("والقيد في القاعدة هو اللي بيحدد المدى", () => {
    expect(read("supabase/migrations/0008_agents_runs.sql")).toContain("score >= 0 and score <= 10");
  });
});
