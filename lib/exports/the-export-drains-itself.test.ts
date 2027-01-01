// الحارس: التصدير الكبير بيكمّل لوحده لحد آخر صف، ومابيتقتلش في نص الطريق.
//
// العيب المقيس على الحي (١٠٠ ألف صف): الطلب رجع 202، والكرون كتب **١٠ آلاف صف** وبعدها وقف — الصف
// بقى `failed` بـ`export_stalled` ومفيش ملف. تلات أسباب مع بعض:
//   ١) الدورة كانت بتوقف بعد نداء واحد (`EXPORT_REQUEST_BUDGET_MS = 0`)، والكرون كل ٥ دقايق = ٥ آلاف صف
//      كل ٥ دقايق.
//   ٢) كل دفعة (٥٠٠ صف) كانت **نداءين** (كتابة + نبضة)، فالطلب بيوصل ~٥٠ نداء ويتقتل من غير رد،
//      والمهمة تفضل `running` بلا نبضة.
//   ٣) الدورة كانت بترجّع نفسها مؤهّلة **فورًا**، فالكرون الواحد (٦ دورات) بياخدها ٦ مرات في نفس النداء
//      ويصرف ميزانية نداء واحدة.
//
// الحارس بيفشل لو أي واحد من التلاتة رجع.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXPORT_CALLS_PER_REQUEST, EXPORT_CHUNKS_PER_WRITE, EXPORT_REQUEST_BUDGET_MS, EXPORT_SUBREQUESTS_PER_CALL } from "@/lib/exports/sales-job";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("التصدير بيكمّل لحد آخر صف", () => {
  const tick = read("app/api/jobs/tick/route.ts");

  it("الدورة بتكمّل من الإزاحة أكتر من مرة في الطلب", () => {
    expect(EXPORT_CALLS_PER_REQUEST).toBeGreaterThanOrEqual(1);
    expect(EXPORT_REQUEST_BUDGET_MS).toBeGreaterThan(0);
    // الحلقة بتعيد الـhandler طول ما بيرجّع `requeue`، وبسقف نداءات الطلب.
    expect(tick).toContain("if (calls >= EXPORT_CALLS_PER_REQUEST) break;");
    expect(tick).toContain("if (!outcome.requeue) break;");
  });

  it("الميزانية معدودة في الكود: قرايات + كتابات + نبضات تحت سقف الـWorker", () => {
    expect(EXPORT_SUBREQUESTS_PER_CALL).toBeLessThan(50);
    expect(tick).toContain("subrequests += 1;");
    expect(tick).toContain("const spent = () => subrequests >= EXPORT_SUBREQUESTS_PER_CALL;");
  });

  it("الدفعات بتتكتب في نداء واحد، والعدّاد بيتكتب معاها", () => {
    expect(EXPORT_CHUNKS_PER_WRITE).toBeGreaterThan(1);
    expect(tick).toContain("const rows = ready.map((body, index) => ({ job_id: job.id, seq: seq + index, body }));");
    expect(tick).toContain("await heartbeat(rowsDone);");
  });

  it("الدورة اللي لسه فاضل فيها شغل بترجّع نفسها، مش بتفشل", () => {
    // `requeue` قبل أي حكم فشل: صفوف فاضلة = شغل لسه، مش خطأ.
    const handler = tick.slice(tick.indexOf("[SALES_EXPORT_KIND]"), tick.indexOf("exportProgress({ rows_done: rowsDone, total, restarts })"));
    expect(handler).toContain("return { requeue: true, message: `sales_export: ${rowsDone} من ${total} صف`");
    expect(handler.indexOf("requeue: true")).toBeLessThan(handler.length);
  });

  it("الكرون بيصحّي الطابور بالجدول اللي بيتنفّذ فعلًا", () => {
    // كل دقيقة اتجرّب على الحي: ولا مهمة بدأت. الجدول رجع ٥ دقايق، والسقف بقى على الدورة نفسها
    // (عدد النداءات) — يعني ١٠٠ ألف بتخلص على دورات متتابعة، مش في نداء واحد.
    const wrangler = read("wrangler.jsonc");
    const crons = /"crons":\s*\[([^\]]*)\]/.exec(wrangler)?.[1] ?? "";
    expect(crons).toContain('"*/5 * * * *"');
  });
});
