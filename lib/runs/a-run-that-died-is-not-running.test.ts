// تشغيل مات (الـWorker اتقتل، أو الطلب خلص من غير ما الرن يقفل) بيفضل `running` للأبد: الزرار بيقول «فيه
// تشغيل شغال — استنى يخلص»، والمستخدم يستنى تشغيل ميت. الرن الساكن بيتمسح قبل ما نبدأ واحد جديد.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isStaleRun } from "./stale";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");

describe("التشغيل اللي مات مش شغال", () => {
  it("بعد ٢٠ دقيقة من غير حركة يبقى ساكن", () => {
    const now = Date.parse("2027-01-01T10:00:00Z");
    expect(isStaleRun({ status: "running", lastMoveAt: "2027-01-01T09:20:00Z" }, now)).toBe(true);
    expect(isStaleRun({ status: "running", lastMoveAt: "2027-01-01T09:55:00Z" }, now)).toBe(false);
  });

  it("والمؤقوف على قرار المستخدم مش ساكن — ده مستني حد", () => {
    const now = Date.parse("2027-01-01T10:00:00Z");
    expect(isStaleRun({ status: "paused_approval", lastMoveAt: "2027-01-01T08:00:00Z" }, now)).toBe(false);
  });

  it("والراوت بيقفل الساكن قبل ما يرفض بتشغيل شغال", () => {
    expect(route).toContain("isStaleRun(");
    // المرحلة اللي كانت «شغالة» بتتحول «موقوفة» عشان الشاشة ماتفضلش تقول شغالة على رن ميت.
    expect(route).toContain('.eq("status", "running")');
  });
});
