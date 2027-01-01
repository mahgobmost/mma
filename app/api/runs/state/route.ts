// «فيه تشغيل موقوف؟» — السؤال اللي الزرار محتاجه عشان يقول «استئناف» بدل «ابدأ».
//
// الاستئناف كان موجود في `/api/runs` بس مفيش زرار بيوصله: التشغيل اللي وقف على الكوتة كان بيقعد
// `paused_approval` للأبد، والمستخدم مالوش طريق يكمّله — كود مدفون. الراوت ده بيقرا الرن الموقوف
// للمشروع، والزرار بيغيّر اسمه على أساسه.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { runWriter } from "../../../../lib/runs/bookkeeping";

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
  if (!runId) return NextResponse.json({ ok: true, paused: null });

  // Where it stopped: the highest stage that finished, and the one that was flagged.
  const stages = await db.from("run_stages").select("stage_no,status").eq("run_id", runId);
  const rows = (stages.data ?? []) as Array<{ stage_no: number; status: string }>;
  const done = rows.filter((row) => row.status === "done").length;
  return NextResponse.json({ ok: true, paused: { runId, done, stoppedAtStage: done + 1 } });
}
