// «حقل مطلوب ناقص (business_goal) · (reasoning) · (frameworks_used)» — والمرحلة خلصت في ٦ ثواني، ومحدش
// شاف الرد اللي الجملة دي بتتكلم عنه. `executeStage` كان بيرجّع قايمة النداءات والراوت كان بيرميها،
// و`stage_calls` فاضي من `0018`. التشخيص من غير الرد الخام تخمين.
//
// القاعدة: كل نداء بيحفظ الرد اللي رجع منه، وطوله قبل القص، ومحاولاته منفصلة.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RAW_KEEP_CHARS, rawOf } from "./execute";

const execute = readFileSync(join(process.cwd(), "lib/runs/execute.ts"), "utf8");
const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");
const sql = readFileSync(join(process.cwd(), "supabase/migrations/0296_stage_calls_keep_the_answer.sql"), "utf8");
const rollback = readFileSync(join(process.cwd(), "supabase/migrations/0296_stage_calls_keep_the_answer.rollback.sql"), "utf8");

describe("الرد الخام بيتحفظ", () => {
  it("الرد القصير بيتحفظ كامل بطوله", () => {
    expect(rawOf('{"summary":"x"}')).toEqual({ rawText: '{"summary":"x"}', rawChars: 15 });
    // ٢٠ ألف حرف بيتحفظوا كاملين: أغلب ردود المراحل أطول من ٤ آلاف، والحد الضيق كان هيقص رد سليم.
    const whole = "س".repeat(RAW_KEEP_CHARS * 2);
    expect(rawOf(whole).rawText).toBe(whole);
  });

  it("الطويل بيتحفظ طرفيه، والطول الأصلي بيتسجل", () => {
    const long = "أ".repeat(2000) + "وسط".repeat(12000) + "ب".repeat(2000);
    const kept = rawOf(long);
    expect(kept.rawChars).toBe(long.length);
    expect(kept.rawText!.startsWith("أ".repeat(2000))).toBe(true);
    expect(kept.rawText!.endsWith("ب".repeat(2000))).toBe(true);
    expect(kept.rawText!.slice(0, RAW_KEEP_CHARS).length).toBe(RAW_KEEP_CHARS);
    // القطع بيبان في الآخر (سقف التوكنز) وفي الأول (سور كود أو شرح) — الاتنين محفوظين.
    expect(kept.rawText!.length).toBeLessThan(long.length);
  });

  it("ومفيش رد يعني null مش نص فاضي", () => {
    expect(rawOf(null)).toEqual({ rawText: null, rawChars: null });
    expect(rawOf(undefined)).toEqual({ rawText: null, rawChars: null });
  });

  it("كل نداء في المرحلة بيمشي بالرد اللي رجع منه", () => {
    const pushes = execute.match(/calls\.push\(\{/g) ?? [];
    const withRaw = execute.match(/\.\.\.rawOf\(/g) ?? [];
    expect(pushes.length).toBeGreaterThan(8);
    expect(withRaw.length).toBe(pushes.length);
  });

  it("والراوت بيكتب النداءات في `stage_calls` — للمرحلة اللي عدّت واللي وقفت", () => {
    expect(route).toContain("recordStageCalls");
    expect(route).toContain("calls: result.calls");
    // النداء قبل فحص حالة المرحلة: المرحلة اللي فشلت هي اللي محتاجة الأثر أكتر.
    expect(route.indexOf("recordStageCalls")).toBeLessThan(route.indexOf('if (result.status === "done")'));
  });

  it("والقاعدة فيها العمودين، والـrollback بيشيلهم من غير ما يمسح السجل", () => {
    expect(sql).toContain("raw_text");
    expect(sql).toContain("raw_chars");
    expect(rollback).toContain("drop column if exists raw_text");
    expect(rollback).not.toContain("delete from");
  });
});
