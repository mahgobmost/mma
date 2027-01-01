// وقف تشغيلة شغالة.
//
// الرن بيمشي على مراحل بتنادي موديل، ومفيش طريقة توقفه كانت مشكلة تشغيل حقيقية: تشغيلة اتفتحت بالغلط
// (أو اتفتحت تاني بعد ما خلصت) كانت بتاكل الكوتة لحد ما تخلص لوحدها. الراوت ده بيقفلها في الحالة اللي
// الحارس بيسمحها (`running → canceled`)، وبيسيب المراحل الشغالة معلّمة بسبب مكتوب — مش سايبها `running`
// على رن ميت.
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { callerOf, canEditWorkspace, forbiddenEdit } from "../../../../lib/api/workspace-guard";
import { humanWriteError } from "@/lib/ui/error-text";

export const dynamic = "force-dynamic";

const LIVE = ["queued", "running", "paused_approval", "paused_quota"];

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

function clientFor(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;

  let body: { runId?: string; projectId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return fail(400, "bad_body", "الجسم مش JSON.");
  }
  const runId = String(body.runId ?? "").trim();
  const projectId = String(body.projectId ?? "").trim();
  if (!runId && !projectId) return fail(400, "missing_target", "لازم رقم التشغيلة أو المشروع عشان نعرف نوقف إيه.");

  const sb = clientFor(token);
  // القراية بجلسة اللي بيسأل، فالرن اللي مش في مساحاته مش بيرجع أصلًا.
  let query = sb.from("runs").select("id,status,workspace_id,project_id").in("status", LIVE);
  query = runId ? query.eq("id", runId) : query.eq("project_id", projectId);
  const live = await query.order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (live.error) return fail(500, "run_read_failed", humanWriteError(live.error, "مقدرناش نقرا التشغيلة."));
  const row = live.data as { id: string; status: string; workspace_id: string | null } | null;
  if (!row) return fail(404, "no_live_run", "مفيش تشغيلة شغالة على المشروع ده — مفيش حاجة تتوقف.");
  // الإيقاف تعديل على مساحة، مش قراية.
  if (!canEditWorkspace(guard.caller, row.workspace_id)) return forbiddenEdit();

  const canceled = await sb
    .from("runs")
    .update({ status: "canceled", finished_at: new Date().toISOString() })
    .eq("id", row.id)
    .in("status", LIVE)
    .select("id");
  if (canceled.error) return fail(400, "run_cancel_failed", humanWriteError(canceled.error, "التشغيلة ماتوقفتش — جرّب تاني."));
  if (!(canceled.data ?? []).length) {
    return fail(409, "run_moved", "التشغيلة اتغيّرت قبل ما نقفلها — حد تاني وقفها أو خلصت. حدّث الشاشة.");
  }

  // المرحلة الشغالة ماتفضلش `running` على رن مقفول: ده بالظبط «الشاشة بتكدب» على شغل ماشي وهو ميت.
  const stages = await sb
    .from("run_stages")
    .update({ status: "flagged", finished_at: new Date().toISOString(), last_error: "الرن اتلغى — المرحلة وقفت في نصها." })
    .eq("run_id", row.id)
    .eq("status", "running")
    .select("id");
  if (stages.error) {
    // الرن اتقفل فعلًا؛ المرحلة محتاجة تنضيف. بنقوله بدل ما نسكت.
    // نص القاعدة الخام مايوصلش للمستخدم: الجملة عربي، والسبب الحقيقي في اللوج.
    console.error(`runs/cancel: stages_not_closed: ${stages.error.message} (${row.id})`);
    return NextResponse.json({ ok: true, canceled: row.id, stages: null, warning: "الرن اتقفل، بس المراحل الشغالة ماقفلتش — جرّب تحديث الصفحة، ولو فضلت شغالة بلّغنا." });
  }
  return NextResponse.json({ ok: true, canceled: row.id, stages: (stages.data ?? []).length });
}
