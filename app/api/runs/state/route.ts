// «فيه تشغيل موقوف؟» — السؤال اللي الزرار محتاجه عشان يقول «استئناف» بدل «ابدأ».
//
// الاستئناف كان موجود في `/api/runs` بس مفيش زرار بيوصله: التشغيل اللي وقف على الكوتة كان بيقعد
// `paused_approval` للأبد، والمستخدم مالوش طريق يكمّله — كود مدفون. الراوت ده بيقرا الرن الموقوف
// للمشروع، والزرار بيغيّر اسمه على أساسه.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { runWriter } from "../../../../lib/runs/bookkeeping";
import { isStaleRun } from "../../../../lib/runs/stale";
import { blockingMissing } from "../../../../lib/runs/input-gate";
import { REQUIRED_FIELDS } from "../../../../lib/brand/required-fields";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "القاعدة مش متظبطة في البيئة." }, { status: 500 });
  const auth = (request.headers.get("authorization") ?? "").replace(/^bearer\s+/i, "").trim();
  if (!auth) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  const projectId = new URL(request.url).searchParams.get("projectId")?.trim() ?? "";
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project", message: "محتاج رقم المشروع." }, { status: 400 });

  // The project is read with the person's own session: RLS decides whether it is hers. Only after that does
  // the paused run get read by the server's account.
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${auth}` } },
  });
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  const project = await sb.from("projects").select("id").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) return NextResponse.json({ ok: false, code: "project_read_failed", message: "مقدرناش نقرا المشروع — جرّب تاني." }, { status: 500 });
  if (!project.data) return NextResponse.json({ ok: false, code: "project_not_found", message: "المشروع مش موجود أو مش من حقك." }, { status: 404 });

  let db;
  try {
    db = runWriter();
  } catch {
    return NextResponse.json({ ok: false, code: "run_writer_unavailable", message: "سجل التشغيل مش متاح دلوقتي — جرّب تاني." }, { status: 500 });
  }
  const paused = await db
    .from("runs")
    .select("id,created_at")
    .eq("project_id", projectId)
    .eq("status", "paused_approval")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (paused.error) return NextResponse.json({ ok: false, code: "run_read_failed", message: "مقدرناش نتأكد من حالة التشغيل — جرّب تاني." }, { status: 500 });
  const runId = String((paused.data as { id?: string } | null)?.id ?? "");
  if (!runId) {
    // رن `running` ساكن: الشاشة بتقرا الحالة كل ما تفتح، فده أرخص مكان يقفله — من غير ما حد يدوس
    // «ابدأ» تاني. قبل كده الرن كان يقعد `running` ويقفل المشروع، والشاشة تقول «شغال» وهو ميت.
    const moving = await db
      .from("runs")
      .select("id,status,updated_at")
      .eq("project_id", projectId)
      .eq("status", "running")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const movingRow = moving.data as { id?: string; status?: string; updated_at?: string | null } | null;
    if (movingRow?.id) {
      const lastStage = await db
        .from("run_stages")
        .select("started_at,finished_at")
        .eq("run_id", movingRow.id)
        .order("stage_no", { ascending: false })
        .limit(1)
        .maybeSingle();
      const moved = (lastStage.data as { finished_at?: string | null; started_at?: string | null } | null) ?? null;
      const stale = isStaleRun({ status: "running", lastMoveAt: moved?.finished_at ?? moved?.started_at ?? null, lastActivityAt: movingRow.updated_at ?? null });
      if (!stale) {
        // تشغيلة حية: الشاشة لازم تقول «شغال» وتقفل الزرار. من غير كده `/plan` كانت بتقول «ابدأ التشغيل»
        // وهي شغالة، والمستخدم يقدر يبدأ تشغيلة تانية على نفس المشروع.
        const stages = await db.from("run_stages").select("stage_no,status").eq("run_id", movingRow.id);
        const rowsOfRun = (stages.data ?? []) as Array<{ stage_no: number; status: string }>;
        const done = rowsOfRun.filter((row) => row.status === "done").length;
        return NextResponse.json({
          ok: true,
          paused: null,
          live: { runId: movingRow.id, done, planned: rowsOfRun.length, stageNo: Math.min(done + 1, rowsOfRun.length || done + 1) },
        });
      }
      if (stale) {
        await db
          .from("run_stages")
          .update({ status: "flagged", finished_at: new Date().toISOString(), last_error: "run_stalled: التشغيل وقف من غير ما مرحلة تسجّل حركة — الشاشة قفلته لما قرأت حالته" })
          .eq("run_id", movingRow.id)
          .eq("status", "running")
          .select("id");
        await db.from("runs").update({ status: "failed" }).eq("id", movingRow.id).select("id").maybeSingle();
      }
    }
    // تشغيلة واقفة مش على الكوتة: المرحلة اللي وقفت سابت آخر محاولتها وسببها في القاعدة، والشاشة بتقراهم
    // من هناك — مش من رد HTTP ضاع مع أول تحديث للصفحة.
    const failed = await db
      .from("runs")
      .select("id")
      .eq("project_id", projectId)
      .eq("status", "failed")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const failedId = String((failed.data as { id?: string } | null)?.id ?? "");
    if (failedId) {
      const stopped = await db
        .from("run_stages")
        .select("agent_key,stage_no,last_error,finished_at")
        .eq("run_id", failedId)
        .eq("status", "flagged")
        .not("last_error", "is", null)
        .order("stage_no", { ascending: false })
        .limit(1)
        .maybeSingle();
      const stoppedRow = stopped.data as { agent_key?: string; stage_no?: number; last_error?: string; finished_at?: string } | null;
      if (stoppedRow?.last_error) {
        return NextResponse.json({
          ok: true,
          paused: null,
          stopped: { runId: failedId, agentKey: stoppedRow.agent_key ?? "", stageNo: stoppedRow.stage_no ?? 0, message: stoppedRow.last_error, at: stoppedRow.finished_at ?? "" },
        });
      }
    }
    return NextResponse.json({ ok: true, paused: null });
  }

  // Where it stopped: the highest stage that finished, and the one that was flagged.
  // `id` لازم: قائمة المراحل الموقوفة بتتبني منه، ومن غيره بتبقى فاضية والحقول الناقصة ماتوصلش للشاشة
  // — البوابة كانت بتوقف التشغيل وتقول «املأهم» ومكانش فيه حقل يتكتب فيه.
  const stages = await db.from("run_stages").select("id,stage_no,status").eq("run_id", runId);
  const rows = (stages.data ?? []) as Array<{ id?: string; stage_no: number; status: string }>;
  const done = rows.filter((row) => row.status === "done").length;

  // البوابة: المرحلة اللي وقفت طلبت حقول أساسية ناقصة. الشاشة بتعرض الحقول دي بحقول كتابة في نفس المكان،
  // عشان المستخدم مايسيبش التشغيل ويروح للبراند برين ويرجع.
  let needsInput: Array<{ field: string; label: string }> = [];
  let optionalFields: Array<{ field: string; label: string; why: string }> = [];
  const flagged = rows.filter((row) => row.status === "flagged").map((row) => row.id).filter(Boolean) as string[];
  if (flagged.length > 0) {
    const output = await db.from("stage_outputs").select("missing").in("run_stage_id", flagged).limit(1).maybeSingle();
    const missing = (output.data as { missing?: unknown } | null)?.missing ?? null;
    // الحقول الأساسية بس: قراءة البراند برين كله (٩٦ حقل) في راوت حالة بتحرق سقف الـWorker المجاني،
    // والمطلوب هنا ١٤ مفتاح معروف.
    const filled = await sb
      .from("brand_brain_fields")
      .select("section_key,field_key,value")
      .eq("project_id", projectId)
      .in("field_key", REQUIRED_FIELDS.map((need) => need.field.slice(need.field.indexOf(".") + 1)))
      .is("deleted_at", null);
    const have = ((filled.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown }>)
      .filter((row) => row.value !== null && row.value !== undefined && String(row.value).trim() !== "")
      .map((row) => `${row.section_key}.${row.field_key}`);
    needsInput = blockingMissing(missing, have);
    // الباقي من الأساسيات: معروض «بيحسّن النتيجة»، مش شرط — والشرط هو اللي المرحلة طلبته.
    const asked = new Set(needsInput.map((need) => need.field));
    optionalFields = REQUIRED_FIELDS.filter((need) => !have.includes(need.field) && !asked.has(need.field)).map((need) => ({
      field: need.field,
      label: need.label,
      why: need.why,
    }));
  }
  return NextResponse.json({ ok: true, paused: { runId, done, stoppedAtStage: done + 1, needsInput, optionalFields } });
}
