// رن مات بيفضل `running` ويمنع كل تشغيل بعده للأبد — ده ضيّع ساعة الصبح، و`34143768` قعد `running`
// والناس فاكرة إنه شغال.
//
// القاعدة: الحكم على **آخر نشاط** للرن (حركة آخر مرحلة أو `updated_at` بتاع الصف)، مش على وجود مرحلة
// مفتوحة — الرن اللي بين مرحلتين عنده مرحلة مفتوحة، والشاشة اللي سابته مش بتكمّل.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isStaleRun } from "./stale";

const route = readFileSync(join(process.cwd(), "app/api/runs/route.ts"), "utf8");
const state = readFileSync(join(process.cwd(), "app/api/runs/state/route.ts"), "utf8");
const now = Date.parse("2027-01-01T10:00:00Z");
const minutesAgo = (n: number) => new Date(now - n * 60_000).toISOString();

describe("الرن الميت مايمسكش المشروع", () => {
  it("ساكن من ٦ دقايق = ميت، ولو عنده مرحلة مفتوحة", () => {
    expect(isStaleRun({ status: "running", lastMoveAt: minutesAgo(6) }, now)).toBe(true);
    expect(isStaleRun({ status: "running", lastMoveAt: minutesAgo(6), lastActivityAt: minutesAgo(6) }, now)).toBe(true);
  });

  it("ورن شغال فعلًا مابيتقفلش", () => {
    expect(isStaleRun({ status: "running", lastMoveAt: minutesAgo(1) }, now)).toBe(false);
    // مرحلة قديمة بس الرن نفسه اتحرك دلوقتي: ده شغل ماشي، مش رن ميت.
    expect(isStaleRun({ status: "running", lastMoveAt: minutesAgo(30), lastActivityAt: minutesAgo(1) }, now)).toBe(false);
  });

  it("والمؤقوف على قرار المستخدم مش ساكن", () => {
    expect(isStaleRun({ status: "paused_approval", lastMoveAt: minutesAgo(600) }, now)).toBe(false);
  });

  it("والراوت بيسأل عن نشاط الرن نفسه، مش المرحلة لوحدها", () => {
    expect(route).toContain("lastActivityAt: busyRow.updated_at");
    expect(route).toContain('.select("id,status,updated_at")');
  });

  it("وشاشة الحالة بتقفل الرن الساكن من غير ما حد يدوس", () => {
    expect(state).toContain("isStaleRun");
    expect(state).toContain("run_stalled");
    expect(state).toContain('.eq("status", "running")');
  });

  it("والسبب بيتكتب في مكان المستخدم يشوفه، مش في اللوج", () => {
    // `last_error` على المرحلة هو اللي شاشة التشغيل بتقراه وتعرضه.
    expect(route).toContain("last_error: \"run_stalled");
    expect(state).toContain("last_error: \"run_stalled");
  });
});
