// تصدير المبيعات كمهمة، مش كطلب بيمسك الـWorker.
//
// الملف اللي على ١٠٠ ألف أوردر مش بيتعمل في رد واحد: اتقاس إن الرد بيتقطع عند ٣٤ ألف صف في ٣٢.٧ ثانية،
// والملف بيوصل ناقص بلا علامة. فالطلب هنا بيسجّل مهمة ويرجّع ٢٠٢ برقمها، والـtick بيبني الملف على دفعات،
// والقراءة بترجّع «بيتجهّز — N من M صف» أو لينك/ملف كامل. مفيش رد بيقول «جاهز» وملف وراه ناقص.
import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../../lib/config";
import { callerOf, forbiddenEdit } from "../../../../../lib/api/workspace-guard";
import { resolveReportWorkspace } from "../../../../../lib/api/report-workspace";
import { activeWorkspaceId } from "../../../../../lib/workspaces/active";
import { reportWindow } from "@/lib/reports/window";
import { humanError } from "@/lib/ui/error-text";
import { EXPORT_BUCKET, serviceKey, signExport } from "../../../../../lib/exports/store";
import { SALES_EXPORT_KIND, exportFileName, exportProgressMessage, exportStalled, type SalesExportPayload } from "@/lib/exports/sales-job";

export const dynamic = "force-dynamic";

/** الدفعات بتتقرا ٥٠ في المرة: ملف ١٠٠ ألف صف = ٥٠ دفعة، مش رحلة لكل دفعة. */
const CHUNKS_PER_READ = 50;
/** ٧ دقايق: أطول من دورة الكرون (٥ دقايق) بدورة، فأي مهمة عدّت المدة دي بلا `started_at` = الطابور واقف. */
const QUEUE_STALL_MS = 7 * 60 * 1000;

function fail(status: number, code: string, message: string) {
  return NextResponse.json({ ok: false, code, message }, { status });
}

function clientFor(token: string): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

function bearer(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

type JobRow = { id: string; status: string; last_error: string | null; workspace_id: string; created_at?: string | null; started_at?: string | null; updated_at?: string | null; run_after?: string | null; payload: SalesExportPayload | null };

export async function POST(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const token = bearer(request);
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const sb = clientFor(token);

  const url = new URL(request.url);
  const window = reportWindow(url.searchParams.get("from"), url.searchParams.get("to"));
  if (!window.ok) return fail(400, window.code, window.message);

  // المساحة بتتحل من العضويات، مش من اللي الطلب بيقوله: نفس اللي بيعمله التقرير نفسه.
  const asked = (url.searchParams.get("workspace") ?? "").trim();
  const fallback = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  const resolved = resolveReportWorkspace({
    asked,
    memberships: guard.caller.workspaceIds.map((workspaceId) => ({
      workspaceId,
      role: (guard.caller.editorWorkspaceIds ?? []).includes(workspaceId) ? "editor" : "viewer",
    })),
    fallbackId: fallback.id,
  });
  if (!resolved.ok) return fail(resolved.status, resolved.code, resolved.message);
  // التصدير بيكتب صف مهمة وملف: ده تعديل، مش قراية.
  if (!(guard.caller.editorWorkspaceIds ?? []).includes(resolved.id)) return forbiddenEdit();

  // العدد قبل أي شغل: ملف مجهول الطول مش بنسجّله، وعدّ فشل = «مش عارفين» مش صفر.
  const counted = await sb
    .from("landing_orders")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", resolved.id)
    .gte("created_at", window.from.toISOString())
    .lt("created_at", window.until.toISOString());
  if (counted.error || typeof counted.count !== "number") {
    return fail(503, "count_failed", `مقدرناش نعرف عدد الأوردرات في الفترة، فمش هنبدأ تصدير ممكن يطلع ناقص. جرّب تاني. (${counted.error?.message ?? "مفيش عدد"})`);
  }

  const org = await sb.from("workspaces").select("organization_id").eq("id", resolved.id).maybeSingle();
  if (org.error) return fail(500, "workspace_read_failed", humanError(org.error, "مقدرناش نقرا المساحة."));
  const organizationId = (org.data as { organization_id?: string | null } | null)?.organization_id ?? null;
  if (!organizationId) return fail(500, "workspace_has_no_org", "المساحة دي مش مربوطة بمنظمة، فمش هنقدر نسجّل مهمة تصدير عليها.");

  const payload: SalesExportPayload = { from: window.from.toISOString(), to: window.until.toISOString(), workspace: resolved.id };
  const created = await sb
    .from("jobs")
    .insert({ workspace_id: resolved.id, organization_id: organizationId, project_id: null, kind: SALES_EXPORT_KIND, status: "queued", payload, created_by: guard.caller.userId })
    .select("id")
    .maybeSingle();
  if (created.error || !created.data) {
    // كتابة مارجّعتش صف = ماحصلتش. الرفض بيتقال بسببه، مش «اتسجل» على مهمة مش موجودة.
    return fail(500, "job_not_created", `مقدرناش نسجّل مهمة التصدير — ${created.error?.message ?? "مفيش صف رجع"}`);
  }
  const jobId = (created.data as { id: string }).id;
  return NextResponse.json(
    {
      ok: true,
      job: jobId,
      status: "queued",
      total: counted.count,
      message: `التصدير اتسجل — ${counted.count} أوردر. الملف بيتجهّز في الخلفية، والصفحة بتتابع رقم ${jobId}.`,
    },
    { status: 202 },
  );
}

/**
 * إيقاف تصدير.
 *
 * مهمة بتقرا وتكتب ومفيش طريقة توقفها = عيب تشغيل: المهمة بتاكل وقت الـWorker والدفعات بتتراكم، وصاحبها
 * ماعندوش زرار. الإيقاف بيقفل الصف `canceled` (ومحاولاته بتتوقف) — والدفعات اللي اتكتبت بتتمسح معاه.
 */
export async function DELETE(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const token = bearer(request);
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const guard = await callerOf(request);
  if (!guard.ok) return guard.response;
  const sb = clientFor(token);
  const jobId = (new URL(request.url).searchParams.get("job") ?? "").trim();
  if (!jobId) return fail(400, "job_missing", "لازم رقم المهمة عشان نعرف نوقف أنهي تصدير.");

  const read = await sb.from("jobs").select("id,status,workspace_id").eq("id", jobId).maybeSingle();
  if (read.error) return fail(500, "job_read_failed", humanError(read.error, "مقدرناش نقرا المهمة."));
  const job = read.data as { id: string; status: string; workspace_id: string } | null;
  if (!job) return fail(404, "job_not_found", "مفيش مهمة تصدير بالرقم ده في حسابك.");
  if (!(guard.caller.editorWorkspaceIds ?? []).includes(job.workspace_id)) return forbiddenEdit();
  if (job.status === "done") return fail(409, "export_already_done", "التصدير ده خلص — مفيش حاجة تتوقف.");
  if (job.status === "canceled") return NextResponse.json({ ok: true, job: job.id, status: "canceled" });

  const canceled = await sb.from("jobs").update({ status: "canceled", finished_at: new Date().toISOString(), last_error: "اتوقف بطلب من صاحب المتجر." }).eq("id", job.id).in("status", ["queued", "running"]).select("id");
  if (canceled.error) return fail(400, "export_cancel_failed", humanError(canceled.error, "التصدير ماتوقفتش — جرّب تاني."));
  if (!(canceled.data ?? []).length) return fail(409, "export_moved", "التصدير اتغيّر قبل ما نقفله — حد تاني وقفه أو خلص. حدّث الشاشة.");
  // الدفعات بتتمسح مع الإيقاف: ملف نصفه مكتوب مش ملف، ومش بنسيبه يتنزّل كأنه كامل.
  const cleared = await sb.from("export_file_chunks").delete().eq("job_id", job.id).select("seq");
  if (cleared.error) console.error(`sales/export: cancel_chunks_not_cleared: ${cleared.error.message} (${job.id})`);
  return NextResponse.json({ ok: true, job: job.id, status: "canceled", message: "التصدير اتوقف، والدفعات اللي اتكتبت اتمسحت." });
}

export async function GET(request: Request) {
  if (!isConfigured) return fail(500, "supabase_not_configured", "Supabase مش متظبط في البيئة.");
  const token = bearer(request);
  if (!token) return fail(401, "not_authenticated", "لازم تسجل دخول الأول.");
  const sb = clientFor(token);
  const url = new URL(request.url);
  const jobId = (url.searchParams.get("job") ?? "").trim();
  if (!jobId) return fail(400, "job_missing", "لازم رقم المهمة عشان نعرف نتكلم عن أنهي تصدير.");

  // القراية بجلسة اللي بيسأل: RLS بيدي مهمات مساحاته بس، فمهمة حد تاني مش هتترجع أصلًا.
  const read = await sb.from("jobs").select("id,status,last_error,workspace_id,payload,created_at,started_at,updated_at,run_after").eq("id", jobId).maybeSingle();
  if (read.error) return fail(500, "job_read_failed", humanError(read.error, "مقدرناش نقرا المهمة."));
  const job = read.data as JobRow | null;
  if (!job) return fail(404, "job_not_found", "مفيش مهمة تصدير بالرقم ده في حسابك.");
  const payload = (job.payload ?? {}) as SalesExportPayload;

  if (job.status === "failed") {
    return fail(409, "export_failed", `التصدير وقف — ${job.last_error ?? "بلا سبب مسجّل"}`);
  }
  if (job.status !== "done") {
    // «queued» من دقايق بلا `started_at` معناها الطابور واقف — مفيش مشغّل بينادي `/api/jobs/tick`.
    const queuedForMs = job.created_at ? Date.now() - new Date(job.created_at).getTime() : 0;
    if (!job.started_at && queuedForMs > QUEUE_STALL_MS) {
      return fail(503, "queue_stalled", "الطابور واقف — المهمة اتسجلت من دقايق ومحدش بدأ ينفّذها. ده عيب تشغيل (المشغّل مش شغّال) مش عيب في البيانات.");
    }
    // حكم على المتجمّد: مهمة `running` من غير نبضة من ٣ دقايق ماتت — بتتقفل `failed` برسالة، مش تفضل
    // «بتتجهّز» للأبد. الشاشة اللي بتقول «بيتجهّز» على مهمة ميتة بتخلي التاجر يسيب متجره ويستنى.
    // المرجع بالترتيب: `updated_at` ثم `started_at` ثم `created_at` — صف قديم بلا `updated_at` كان
    // بيفلت من الحكم ويفضل `running` للأبد.
    const stalled = exportStalled({
      status: job.status,
      lastProgressAt: job.updated_at ?? job.started_at ?? job.created_at ?? null,
      runAfter: job.run_after ?? null,
    });
    if (stalled.stalled) {
      const reason = `التصدير وقف — مفيش تقدّم من ${stalled.minutes} دقيقة (آخر صف اتكتب: ${payload.rows_done ?? 0}${typeof payload.total === "number" ? ` من ${payload.total}` : ""}). جرّب تصدير تاني، ولو اتكرر قسّم الفترة على شهور.`;
      const closed = await sb.from("jobs").update({ status: "failed", finished_at: new Date().toISOString(), last_error: reason }).eq("id", job.id).in("status", ["queued", "running"]).select("id");
      if (closed.error) console.error(`sales/export: stall_not_recorded: ${closed.error.message} (${job.id})`);
      return fail(503, "export_stalled", reason);
    }
    // لسه بيتجهّز: العدد اللي اتكتب من العدد الكلي، وعمر آخر تقدّم — مش «شغال» بلا رقم ولا وقت.
    return NextResponse.json({
      ok: true,
      status: "building",
      job: job.id,
      rows: payload.rows_done ?? 0,
      total: payload.total ?? null,
      last_progress_at: job.updated_at ?? null,
      message: exportProgressMessage(payload, job.updated_at ?? job.created_at ?? null, new Date(), String(job.status ?? "running")),
    });
  }

  const name = exportFileName(payload);
  const rows = typeof payload.total === "number" ? payload.total : null;
  if (payload.storage?.kind === "bucket") {
    const key = serviceKey();
    if (!key.ok) return fail(500, "service_key_missing", key.reason);
    const admin = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });
    const link = await signExport(admin as unknown as Parameters<typeof signExport>[0], payload.storage.path, undefined, job.workspace_id);
    if (!link.ok || !link.url) return fail(500, "export_sign_failed", `الملف موجود بس مقدرناش نوقّع لينك — ${link.error ?? "بلا رابط"}`);
    return NextResponse.json({ ok: true, status: "ready", job: job.id, rows, name, url: link.url, message: `الملف جاهز — ${rows ?? 0} صف. اللينك صالح ساعة.` });
  }

  const downloadUrl = `/api/reports/sales/export?job=${job.id}&download=1`;
  if (url.searchParams.get("download") !== "1") {
    return NextResponse.json({ ok: true, status: "ready", job: job.id, rows, name, url: downloadUrl, message: `الملف جاهز — ${rows ?? 0} صف.` });
  }

  // التنزيل: الدفعات بالترتيب، وبتتبعت وهي بتتقرا. قراية فشلت في النص = سطر بيقول إن الملف مقطوع،
  // مش ملف بيسكت على نقصه.
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let offset = 0;
      for (;;) {
        const page = await sb
          .from("export_file_chunks")
          .select("seq,body")
          .eq("job_id", job.id)
          .order("seq", { ascending: true })
          .range(offset, offset + CHUNKS_PER_READ - 1);
        if (page.error) {
          controller.enqueue(encoder.encode(`\n#,"الملف مقطوع","${page.error.message.replace(/"/g, '""')}"\n`));
          break;
        }
        const chunks = (page.data ?? []) as Array<{ body: string }>;
        for (const chunk of chunks) controller.enqueue(encoder.encode(chunk.body));
        if (chunks.length < CHUNKS_PER_READ) break;
        offset += chunks.length;
      }
      controller.close();
    },
  });
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
      "X-Total-Rows": String(rows ?? ""),
      "X-Export-Bucket": EXPORT_BUCKET,
    },
  });
}
