// تصدير مات مايفضلش «بيتجهّز».
//
// اتقاس على الحي: مهمتين كبيرتين (١٤ دفعة / ٢.٦٤ ميجا و٨ دفعات / ١.٥٧ ميجا) وقفوا في النص، وصف المهمة
// فضل `running` للأبد — والـAPI بيقول للثلاثة «بيتجهّز — بنعدّ أوردرات الفترة». الصغيرة (١٠٦ بايت) خلصت
// في ثانية، فالعيب في الطلب الطويل مش في الداتا: الـWorker بيقطع الطلب عند ~٥٠ نداء فرعي، والطلب بيتقتل
// **من غير رد**، فالمهمة ماتعرفش إنها ماتت.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EXPORT_CHUNKS_PER_WRITE, EXPORT_PAGES_PER_CALL, EXPORT_ROWS_PER_CHUNK, EXPORT_STALL_MS, EXPORT_SUBREQUESTS_PER_CALL, exportProgressMessage, exportStalled } from "@/lib/exports/sales-job";

const root = process.cwd();
const tick = readFileSync(join(root, "app/api/jobs/tick/route.ts"), "utf8");
const route = readFileSync(join(root, "app/api/reports/sales/export/route.ts"), "utf8");

describe("الطلب الطويل بيتقسم على سقف نداءات", () => {
  it("السقف اللي بيحكم هو عدد النداءات، مش الوقت ولا الصفحات", () => {
    // الصفحات مش التكلفة لوحدها: كل دفعة كانت نداءين (كتابة + نبضة)، فالسقف اللي بيحمي الطلب من
    // القتل هو ميزانية نداءات معدودة في الكود.
    expect(EXPORT_PAGES_PER_CALL).toBeGreaterThan(0);
    expect(EXPORT_SUBREQUESTS_PER_CALL).toBeGreaterThan(0);
    expect(EXPORT_SUBREQUESTS_PER_CALL).toBeLessThanOrEqual(40);
    expect(tick).toContain("spent()");
  });

  it("الـhandler بيقف عند السقف", () => {
    expect(tick).toContain("pages >= EXPORT_PAGES_PER_CALL");
  });

  it("وكل دفعة بتعمل نبضة على صف المهمة", () => {
    expect(tick).toContain("export_heartbeat_failed");
    expect(tick).toContain("updated_at: new Date().toISOString()");
  });

  it("والعدّاد بيتكتب مع كل دفعة، مش في آخر الدورة", () => {
    // اتقاس: الدورة كتبت ٥ دفعات / ٩٧٨ كيلو والرسالة قالت «آخر صف اتكتب: 0».
    expect(tick).toContain("payload: { ...base, rows_done: written }");
    expect(tick).toContain("await heartbeat(rowsDone)");
  });

  it("والدفعة صغيرة: ٥٠٠ صف، مش ٢٠٠٠ — وبتتكتب في نداء واحد مع غيرها", () => {
    expect(EXPORT_ROWS_PER_CHUNK).toBeLessThanOrEqual(500);
    // الدفعة الصغيرة كانت بتتقاصّ بنداءين لكل دفعة: ١٠ آلاف صف = ٢٠ نداء كتابة، والطلب بيتقتل.
    expect(EXPORT_CHUNKS_PER_WRITE).toBeGreaterThan(1);
    expect(tick).toContain("ready.map((body, index) => ({ job_id: job.id");
  });
});

describe("المتجمّد بيتحكم عليه", () => {
  const now = new Date("2027-01-01T22:00:00Z");

  it("running من غير نبضة ٣ دقايق = ماتت", () => {
    const verdict = exportStalled({ status: "running", lastProgressAt: "2027-01-01T21:55:00Z", now });
    expect(verdict.stalled).toBe(true);
    if (verdict.stalled) expect(verdict.minutes).toBe(5);
  });

  it("مهمة في الطابور مستنية الكرون مش «ماتت» بعد ٣ دقايق", () => {
    // اتقاس: دورة كتبت ١٥,٠٠٠ صف ورجّعت نفسها للطابور، والحكم بـ٣ دقايق قال `export_failed` على مهمة
    // شغالة صح. المرجوع للطابور بيستنى كرون (٥ دقايق)، فالنافذة ١٠.
    const verdict = exportStalled({ status: "queued", lastProgressAt: "2027-01-01T21:56:00Z", runAfter: "2027-01-01T21:56:00Z", now });
    expect(verdict.stalled).toBe(false);
    const late = exportStalled({ status: "queued", lastProgressAt: "2027-01-01T21:40:00Z", runAfter: "2027-01-01T21:40:00Z", now });
    expect(late.stalled).toBe(true);
  });

  it("صف قديم بلا updated_at بيتحكم عليه من created_at", () => {
    const route = readFileSync(join(root, "app/api/reports/sales/export/route.ts"), "utf8");
    expect(route).toContain("job.updated_at ?? job.started_at ?? job.created_at");
  });

  it("والدورة بترجّع نفسها مؤهّلة بعد ثانيتين — مش فورًا في نفس النداء", () => {
    // الفورًا كانت بتخلي الكرون الواحد (٦ دورات) ياخد نفس المهمة ٦ مرات في نداء واحد، فميزانية
    // النداءات بتتصرف كلها والطلب بيتقتل. ثانيتين = الكرون اللي بعده، كل دقيقة.
    expect(tick).toContain('run_after: new Date(Date.now() + 2000).toISOString()');
  });

  it("نبضة جديدة = لسه شغال", () => {
    expect(exportStalled({ status: "running", lastProgressAt: "2027-01-01T21:59:30Z", now }).stalled).toBe(false);
  });

  it("مهمة خلصت أو فشلت مش «متجمّدة»", () => {
    expect(exportStalled({ status: "done", lastProgressAt: "2027-01-01T20:00:00Z", now }).stalled).toBe(false);
    expect(exportStalled({ status: "failed", lastProgressAt: "2027-01-01T20:00:00Z", now }).stalled).toBe(false);
  });

  it("الراوت بيقفلها failed بسبب مكتوب، مش يسيبها running", () => {
    expect(route).toContain("exportStalled(");
    expect(route).toContain('status: "failed"');
    expect(route).toContain("export_stalled");
  });

  it("وحد المتجمّد ٣ دقايق", () => {
    expect(EXPORT_STALL_MS).toBe(180000);
  });
});

describe("الشاشة بتقول الحقيقة", () => {
  it("العدد وعمر آخر تقدّم", () => {
    const now = new Date("2027-01-01T22:00:00Z");
    const text = exportProgressMessage({ from: "x", to: "y", workspace: "w", total: 100000, rows_done: 8 }, "2027-01-01T21:49:00Z", now);
    expect(text).toContain("8");
    expect(text).toContain("100000");
    expect(text).toContain("11 دقيقة");
  });
});

describe("والتصدير بيتوقف لما يتطلب", () => {
  it("راوت الإيقاف موجود وبيسأل عن الدور", () => {
    expect(route).toContain("export async function DELETE(");
    expect(route).toContain("forbiddenEdit()");
    expect(route).toContain('status: "canceled"');
    // الدفعات بتتمسح مع الإيقاف: نص ملف مايتنزّلش كأنه كامل.
    expect(route).toContain('.from("export_file_chunks").delete()');
  });
});
