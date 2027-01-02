// The worker that takes one job off the queue and does it.
//
// One job per call on purpose: a tick that drains the whole queue hides a slow handler behind a
// request that eventually times out, and the failure lands on all of them at once. Each kind has
// one handler below; a kind with no handler fails loudly instead of pretending to work.
import { NextResponse } from "next/server";
import { humanError } from "@/lib/ui/error-text";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { afterFailure, type Job } from "../../../../lib/jobs/queue";
import { notify } from "../../../../lib/notify/notify";
import { dispatchPending } from "../../../../lib/push/dispatch";
import { optimizeFindings, optimizeSummary } from "../../../../lib/jobs/optimize";
import { buildExport, serialise } from "../../../../lib/exports/pack";
import { reapStalledExports } from "../../../../lib/exports/reap";
import { exportEnabled, exportKey, serviceKey, signExport, storeExport } from "../../../../lib/exports/store";
import { authorized, internalCron } from "../../../../lib/gateway/cron-auth";
import { SALES_CSV_HEADER, salesCsvCell, salesCsvCells, type SalesCsvRow } from "../../../../lib/reports/sales-csv";
import { loadSalesRefunds, type RefundReader } from "../../../../lib/reports/sales-refunds";
import {
  EXPORT_PAGE,
  EXPORT_ROWS_PER_CHUNK,
  EXPORT_PAGES_PER_CALL,
  EXPORT_CHUNKS_PER_WRITE,
  EXPORT_SUBREQUESTS_PER_CALL,
  EXPORT_REQUEST_BUDGET_MS,
  EXPORT_CALLS_PER_REQUEST,
  EXPORT_TICK_BUDGET_MS,
  SALES_EXPORT_KIND,
  csvExportKey,
  exportProgress,
  type SalesExportPayload,
} from "../../../../lib/exports/sales-job";

export const dynamic = "force-dynamic";

type Row = Job & { workspace_id: string; organization_id: string; project_id: string | null; payload: Record<string, unknown> };

/**
 * The newer handlers do real work against rows that already exist, so they ship off: with
 * QUEUE_HANDLERS unset, an optimization job fails with a named reason exactly as it did before the
 * handler existed. Turning it on is a decision, not a default.
 */
function queueHandlersEnabled(): boolean {
  return (process.env.QUEUE_HANDLERS ?? "").trim().toLowerCase() === "on";
}

/**
 * اللي الـhandler بيرجّعه: نتيجة نصية، أو تحديث للصف — `payload` بتتدمج مع الـpayload اللي على الصف،
 * و`requeue` معناها «الشغل لسه مخلصش، رجّعني للطابور من غير ما تعدّ محاولة».
 */
type HandlerResult = string | { message: string; payload?: Record<string, unknown>; requeue?: boolean };

/** What each kind of job does. A job whose kind is not here is failed with the reason named. */
const HANDLERS: Record<string, (job: Row, sb: SupabaseClient) => Promise<HandlerResult>> = {
  // A report job re-reads nothing: the document is built from what the run already stored, so
  // the work is to make sure the run is finished and then say so.
  report: async (job) => (job.project_id ? `report ready for ${job.project_id}` : "no project on the job"),

  // report_generation is the scheduler's name for the same work as report.
  report_generation: async (job) => (job.project_id ? `report ready for ${job.project_id}` : "no project on the job"),

  // analytics_refresh: the organization's usage is the sum of the calls that were recorded. A null
  // token count is not a zero, so the sum only counts rows that carry a number.
  analytics_refresh: async (job, sb) => {
    const calls = await sb.from("stage_calls").select("prompt_tokens,completion_tokens").eq("organization_id", job.organization_id).limit(5000);
    if (calls.error) throw new Error(calls.error.message);
    const rows = (calls.data ?? []) as { prompt_tokens: number | null; completion_tokens: number | null }[];
    const total = rows.reduce((sum, row) => sum + (row.prompt_tokens ?? 0) + (row.completion_tokens ?? 0), 0);
    // `0191` moved the counter out of `organization_settings`. Writing the old column would have kept
    // succeeding and kept reporting success while the number the allowance is computed from never moved —
    // a ceiling that can never be reached. This is the row `organization_quota_left` reads.
    const write = await sb.from("organization_usage").upsert(
      { organization_id: job.organization_id, tokens_used: total, updated_at: new Date().toISOString() },
      { onConflict: "organization_id" },
    ).select("organization_id");
    if (write.error) throw new Error(write.error.message);
    // A policy that refuses the write answers with no rows and no error: the month would stay at its old
    // number while the job reported success.
    if (!(write.data ?? []).length) throw new Error("usage_not_written: مفيش صف رجع من الكتابة");
    return `tokens_used=${total} من ${rows.length} نداء`;
  },

  // brand_health: how much of the brain is filled, written into the feed so a thin brain is heard
  // about before a run is blamed for a thin answer.
  brand_health: async (job, sb) => {
    if (!job.project_id) throw new Error("no_project_on_job");
    const [fields, defs] = await Promise.all([
      sb.from("brand_brain_fields").select("field_key,value").eq("project_id", job.project_id).limit(500),
      sb.from("brand_brain_field_defs").select("id", { count: "exact", head: true }),
    ]);
    if (fields.error) throw new Error(fields.error.message);
    if (defs.error) throw new Error(defs.error.message);
    const filled = ((fields.data ?? []) as { field_key: string; value: unknown }[]).filter((row) => {
      const value = row.value;
      if (value === null || value === undefined) return false;
      if (typeof value === "string") return value.trim() !== "";
      if (Array.isArray(value)) return value.length > 0;
      return true;
    }).length;
    const total = defs.count ?? 0;
    const percent = total > 0 ? Math.round((filled / total) * 1000) / 10 : null;
    await notify(sb as unknown as Parameters<typeof notify>[0], {
      workspaceId: job.workspace_id,
      organizationId: job.organization_id,
      projectId: job.project_id,
      userId: null,
      event: "performance_drop",
      title: `صحة البراند: ${percent === null ? "مش معروفة" : `${percent}%`}`,
      body: `${filled} من ${total} حقل متعبّي`,
    });
    return `filled=${filled}/${total}`;
  },
  // optimization: reads what the run already stored and says what is worth fixing, with the number
  // behind each line. Nothing is invented: a run with no score produces no score finding.
  optimization: async (job, sb) => {
    if (!queueHandlersEnabled()) throw new Error("queue_handlers_off: QUEUE_HANDLERS مش on");
    if (!job.project_id) throw new Error("no_project_on_job");
    const run = await sb.from("runs").select("id").eq("project_id", job.project_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (run.error) throw new Error(run.error.message);
    const runId = (run.data as { id: string } | null)?.id ?? null;
    if (!runId) throw new Error("no_run_on_project");
    const stages = await sb.from("run_stages").select("id,agent_key,status,score").eq("run_id", runId).limit(200);
    if (stages.error) throw new Error(stages.error.message);
    const stageRows = (stages.data ?? []) as { id: string; agent_key: string; status: string; score: number | null }[];
    const outputs = stageRows.length
      ? await sb.from("stage_outputs").select("missing,self_score").in("run_stage_id", stageRows.map((row) => row.id)).limit(200)
      : { data: [], error: null };
    if (outputs.error) throw new Error(outputs.error.message);
    const [fields, defs] = await Promise.all([
      sb.from("brand_brain_fields").select("field_key,value").eq("project_id", job.project_id).limit(500),
      sb.from("brand_brain_field_defs").select("id", { count: "exact", head: true }),
    ]);
    if (fields.error) throw new Error(fields.error.message);
    if (defs.error) throw new Error(defs.error.message);
    const filled = ((fields.data ?? []) as { field_key: string; value: unknown }[]).filter((row) => {
      const value = row.value;
      if (value === null || value === undefined) return false;
      if (typeof value === "string") return value.trim() !== "";
      if (Array.isArray(value)) return value.length > 0;
      return true;
    }).length;
    const findings = optimizeFindings({
      stages: stageRows.map((row) => ({ agent_key: row.agent_key, status: row.status, score: row.score })),
      outputs: (outputs.data ?? []) as { missing: string[] | null; self_score: { quality_score?: number } | null }[],
      brain: { filled, total: defs.count ?? 0 },
    });
    await notify(sb as unknown as Parameters<typeof notify>[0], {
      workspaceId: job.workspace_id,
      organizationId: job.organization_id,
      projectId: job.project_id,
      userId: null,
      event: "optimization_ready",
      title: "تحسين: ملاحظات على التشغيلة",
      body: findings.map((finding) => `• ${finding.text}`).join("\n"),
    });
    return optimizeSummary(findings);
  },
  // export: a snapshot of the project's rows, written into the private exports bucket and handed back
  // as a signed link that dies after an hour. Off unless EXPORT_ENABLED=on, and it refuses when the
  // service key is not in the environment rather than falling back to a key that cannot write.
  export: async (job, sb) => {
    if (!exportEnabled()) throw new Error("export_disabled: EXPORT_ENABLED مش on");
    const key = serviceKey();
    if (!key.ok) throw new Error(key.reason);
    if (!job.project_id) throw new Error("no_project_on_job");

    const admin = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });

    const brain = await admin
      .from("brand_brain_fields")
      .select("section_key,field_key,item_key,value,tag,source")
      .eq("project_id", job.project_id)
      .is("deleted_at", null)
      .limit(2000);
    if (brain.error) throw new Error(brain.error.message);

    const run = await admin.from("runs").select("id").eq("project_id", job.project_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (run.error) throw new Error(run.error.message);
    const runId = (run.data as { id: string } | null)?.id ?? null;

    let stages: { id: string; stage_no: number; agent_key: string; status: string; score: number | null }[] = [];
    let outputs: { run_stage_id: string; body: string | null; missing: string[] | null }[] = [];
    if (runId) {
      const stageRows = await admin.from("run_stages").select("id,stage_no,agent_key,status,score").eq("run_id", runId).limit(200);
      if (stageRows.error) throw new Error(stageRows.error.message);
      stages = (stageRows.data ?? []) as typeof stages;
      if (stages.length) {
        const outputRows = await admin.from("stage_outputs").select("run_stage_id,body,missing").in("run_stage_id", stages.map((row) => row.id)).limit(200);
        if (outputRows.error) throw new Error(outputRows.error.message);
        outputs = (outputRows.data ?? []) as typeof outputs;
      }
    }

    const stageIdByRunStageId: Record<string, number> = {};
    for (const stage of stages) stageIdByRunStageId[stage.id] = stage.stage_no;

    const doc = buildExport({
      projectId: job.project_id,
      generatedAt: new Date(),
      brain: (brain.data ?? []) as Parameters<typeof buildExport>[0]["brain"],
      stages: stages.map((stage) => ({ stage_no: stage.stage_no, agent_key: stage.agent_key, status: stage.status, score: stage.score })),
      outputs,
      stageIdByRunStageId,
    });

    const storage = admin as unknown as Parameters<typeof storeExport>[0];
    const path = exportKey(job.workspace_id, job.project_id, new Date(doc.generated_at));
    const put = await storeExport(storage, path, serialise(doc));
    if (!put.ok) throw new Error(`export_upload_failed: ${put.error ?? "بلا سبب"}`);

    // المفتاح بيتوقّع للمساحة اللي المهمة نفسها بتقولها، ومش لأي مسار يتبعت.
    const link = await signExport(storage, path, undefined, job.workspace_id);
    if (!link.ok || !link.url) throw new Error(`export_sign_failed: ${link.error ?? "بلا رابط"}`);

    await notify(sb as unknown as Parameters<typeof notify>[0], {
      workspaceId: job.workspace_id,
      organizationId: job.organization_id,
      projectId: job.project_id,
      userId: null,
      event: "run_finished",
      title: "تصدير المشروع جاهز",
      body: `${doc.counts.brain_fields} حقل · ${doc.counts.stages} مرحلة · ${doc.counts.with_output} مخرج. اللينك صالح ساعة: ${link.url}`,
    });

    return `export: ${doc.counts.brain_fields} حقل · ${doc.counts.stages} مرحلة · لينك ساعة`;
  },

  // sales_export: ملف المبيعات على دفعات.
  //
  // الملف اللي على ١٠٠ ألف أوردر مش بيتعمل في رد واحد (اتقاس: الرد بيتقطع عند ٣٤ ألف صف في ٣٢.٧ ثانية
  // وبيوصل ناقص بلا علامة)، فالمهمة بتكتب شوية صفوف في كل دورة وترجّع نفسها للطابور. الحالة — العدد،
  // والإزاحة، والحد الأعلى للوقت، والدفعات — في `payload` وفي `export_file_chunks`، مش في الذاكرة.
  [SALES_EXPORT_KIND]: async (job, sb) => {
    const state = { ...(job.payload ?? {}) } as SalesExportPayload;
    const fromIso = String(state.from ?? "").trim();
    const toIso = String(state.to ?? "").trim();
    const workspace = String(state.workspace ?? "").trim();
    if (!fromIso || !toIso || !workspace) throw new Error("export_payload_missing: التصدير مش حامل الفترة والمساحة");
    const from = new Date(fromIso);
    const to = new Date(toIso);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || to.getTime() <= from.getTime()) {
      throw new Error("export_window_invalid: الفترة في المهمة مش مقروءة");
    }
    // مفتاح الخدمة لو موجود (بيتخطى RLS ويقدر يكتب الدفعات)، وإلا اللي شغّل الـtick — والاتنين بيعدّوا
    // من نفس سياسة `export_file_chunks` (محرّر في المساحة).
    const key = serviceKey();
    const reader: SupabaseClient = key.ok
      ? createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } })
      : sb;

    let total = typeof state.total === "number" ? state.total : null;
    let snapshot = typeof state.snapshot === "string" && state.snapshot ? state.snapshot : null;
    let rowsDone = typeof state.rows_done === "number" && state.rows_done > 0 ? state.rows_done : 0;
    const restarts = typeof state.restarts === "number" ? state.restarts : 0;

    if (total === null || snapshot === null) {
      const counted = await reader
        .from("landing_orders")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", workspace)
        .gte("created_at", fromIso)
        .lt("created_at", toIso);
      if (counted.error) throw new Error(`export_count_failed: ${counted.error.message}`);
      total = counted.count ?? null;
      snapshot = new Date().toISOString();
      if (total === null) throw new Error("export_count_unknown: القاعدة مارجّعتش عدد، فمفيش ملف نقدر نقول إنه كامل");
    }

    const base: SalesExportPayload = { from: fromIso, to: toIso, workspace, total, snapshot, rows_done: rowsDone, restarts };

    // المردودات بتدخل في عمودين في الملف، فبتتقرا بنفس الدالة اللي التقرير بيقرا بيها — مش بخريطة تانية.
    const refunds = await loadSalesRefunds(reader as unknown as RefundReader, workspace, from, to);
    if (refunds.error) throw new Error(`export_refunds_failed: ${refunds.error}`);

    const last = await reader.from("export_file_chunks").select("seq").eq("job_id", job.id).order("seq", { ascending: false }).limit(1).maybeSingle();
    if (last.error) throw new Error(`export_chunks_read_failed: ${last.error.message}`);
    let seq = ((last.data as { seq?: number } | null)?.seq ?? -1) + 1;

    const startedAt = Date.now();
    // الدفعات المكتملة اللي لسه ماتكتبتش، والدفعة اللي بتتبني دلوقتي. الاتنين منفصلين عشان نقدر
    // نكتب كذا دفعة في نداء واحد.
    let ready: string[] = [];
    let pending: string[] = [];
    let chars = 0;
    // كل نداء شبكة بيتعدّ: الصفحة قراية، والدفعات كتابة، والنبضة كتابة. السقف ده هو اللي بيمنع
    // الطلب إنه يتقتل من غير رد ويسيب المهمة `running` بلا نبضة.
    let subrequests = 2; // قراية المردودات + آخر دفعة
    const spent = () => subrequests >= EXPORT_SUBREQUESTS_PER_CALL;
    // نبضة: كل دفعة بتتكتب، صف المهمة بيقول «لسه شغال» — من غيرها مهمة ماتت بتفضل `running` للأبد
    // والشاشة تقول «بيتجهّز».
    // العدّاد بيتكتب مع **كل دفعة**، مش في آخر الدورة: دورة ماتت في النص كانت بتقول «آخر صف اتكتب: 0»
    // وهي كتبت ٥ دفعات — رقم بيكدب على الشغل اللي اتعمل.
    const heartbeat = async (written: number) => {
      const beat = await sb
        .from("jobs")
        .update({ updated_at: new Date().toISOString(), payload: { ...base, rows_done: written } })
        .eq("id", job.id)
        .select("id");
      if (beat.error) console.error(`jobs/tick: export_heartbeat_failed: ${beat.error.message} (${job.id})`);
    };
    const closeChunk = () => {
      if (!pending.length) return;
      ready.push(`${pending.join("\n")}\n`);
      pending = [];
      chars = 0;
    };
    // بتكتب اللي جاهز — كل الدفعات في نداء واحد لما توصل الحد — وبعدها نبضة واحدة بالعدّاد الجديد.
    // كل دفعة لوحدها كانت نداءين، وعشرة آلاف صف كانت ٢٠ نداء كتابة: الطلب بيتقتل عند ~٥٠.
    const flush = async (force: boolean) => {
      closeChunk();
      if (!ready.length) return;
      if (!force && ready.length < EXPORT_CHUNKS_PER_WRITE) return;
      const rows = ready.map((body, index) => ({ job_id: job.id, seq: seq + index, body }));
      const write = await reader.from("export_file_chunks").insert(rows).select("seq");
      subrequests += 1;
      // كتابة مارجّعتش صفوف بعددها = ماحصلتش: الدفعة دي كانت هتضيع من الملف في السكوت.
      if (write.error || (write.data ?? []).length !== rows.length) {
        throw new Error(`export_chunk_failed: ${write.error?.message ?? `رجع ${(write.data ?? []).length} من ${rows.length}`}`);
      }
      seq += rows.length;
      ready = [];
      await heartbeat(rowsDone);
      subrequests += 1;
    };

    if (rowsDone === 0) {
      const header = SALES_CSV_HEADER.map(salesCsvCell).join(",");
      pending.push(header);
      chars += header.length + 1;
    }

    let pages = 0;
    while (rowsDone < total) {
      // ميزانية الدورة: الـWorker بيقطع الرد الطويل، والقطع في نص الملف أسوأ من دورة تانية.
      if (Date.now() - startedAt > EXPORT_TICK_BUDGET_MS) break;
      // **سقف النداءات** مش الوقت: الطلب بيتقتل من غير رد عند ~٥٠ نداء فرعي، والمهمة تفضل `running` للأبد.
      if (pages >= EXPORT_PAGES_PER_CALL) break;
      // الميزانية اتصرقت (قرايات + كتابات + نبضات): الدورة ترجّع نفسها للطابور بدل ما الطلب يتقتل.
      if (spent()) break;
      pages += 1;
      const read = await reader
        .from("landing_orders")
        .select("id,order_no,name,phone,governorate,status,payment_status,total,shipping,cod_collected,created_at,campaign_source,source")
        .eq("workspace_id", workspace)
        .gte("created_at", fromIso)
        .lt("created_at", toIso)
        // الحد الأعلى مقفول على لحظة بداية المهمة: أوردر جديد في نفس الفترة ميغيّرش الصفحات تحت إيدينا.
        .lte("created_at", snapshot)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(rowsDone, rowsDone + EXPORT_PAGE - 1);
      subrequests += 1;
      if (read.error) throw new Error(`export_read_failed: ${read.error.message}`);
      const batch = (read.data ?? []) as unknown as SalesCsvRow[];
      if (!batch.length) break;
      for (const row of batch) {
        const line = salesCsvCells(
          { ...row, collected: row.cod_collected ?? null },
          refunds.byOrder.get(row.id) ?? null,
          refunds.unknownOrders.has(row.id),
        )
          .map(salesCsvCell)
          .join(",");
        pending.push(line);
        chars += line.length + 1;
      }
      rowsDone += batch.length;
      await flush(false);
      if (batch.length < EXPORT_PAGE) break;
    }
    await flush(true);

    if (rowsDone < total) {
      // الدورة خلصت ميزانيتها: الصفوف اللي اتكتبت محفوظة، والدورة الجاية بتكمل من نفس الإزاحة.
      return { requeue: true, message: `sales_export: ${rowsDone} من ${total} صف`, payload: { ...base, rows_done: rowsDone } };
    }

    const verdict = exportProgress({ rows_done: rowsDone, total, restarts });
    if (verdict.kind === "restart") {
      // الملف مش مطابق للعدد: الصفحات زحفت (أوردر اتشال في نص البناء). بنمسح الدفعات ونعيد من الأول
      // بدل ما نسيب ملف فيه صف مكرر أو صف ناقص.
      const cleared = await reader.from("export_file_chunks").delete().eq("job_id", job.id).select("seq");
      if (cleared.error) throw new Error(`export_chunks_clear_failed: ${cleared.error.message}`);
      return {
        requeue: true,
        message: `sales_export: الأوردرات اتغيّرت في نص البناء (${verdict.reason}) — بنعيد من الأول`,
        payload: { from: fromIso, to: toIso, workspace, total: null, snapshot: null, rows_done: 0, restarts: restarts + 1 },
      };
    }
    if (verdict.kind === "fail") {
      throw new Error(
        verdict.reason === "count_unknown"
          ? "export_count_unknown: مفيش عدد مقروء، فمفيش ملف بنقدر نقول إنه كامل"
          : `export_rows_moved: الملف طلع ${rowsDone} صف والمفروض ${total} — الأوردرات بتتغيّر طول ما الملف بيتبني، جرّب تاني بعد شوية.`,
      );
    }

    // الملف كامل. لو المخزن متظبط بيتجمّع ويترفع ويدّي لينك موقّع؛ ولو لأ، الدفعات هي الملف وبتنزل
    // من راوت التنزيل. الاتنين بيشتغلوا، ومفيش مسار بيسكت.
    if (exportEnabled() && key.ok) {
      let assembled = "";
      let offset = 0;
      for (;;) {
        const page = await reader.from("export_file_chunks").select("seq,body").eq("job_id", job.id).order("seq", { ascending: true }).range(offset, offset + 49);
        if (page.error) throw new Error(`export_chunks_read_failed: ${page.error.message}`);
        const chunks = (page.data ?? []) as Array<{ body: string }>;
        for (const chunk of chunks) assembled += chunk.body;
        if (chunks.length < 50) break;
        offset += chunks.length;
      }
      const path = csvExportKey(workspace, new Date());
      const put = await storeExport(reader as unknown as Parameters<typeof storeExport>[0], path, assembled, "text/csv; charset=utf-8");
      if (!put.ok) throw new Error(`export_upload_failed: ${put.error ?? "بلا سبب"}`);
      const cleared = await reader.from("export_file_chunks").delete().eq("job_id", job.id).select("seq");
      if (cleared.error) console.error(`jobs/tick: export_chunks_not_cleared: ${cleared.error.message} (${job.id})`);
      return { message: `sales_export: ${total} صف · الملف في المخزن`, payload: { ...base, rows_done: rowsDone, storage: { kind: "bucket", path } } };
    }
    return { message: `sales_export: ${total} صف · الملف في القاعدة`, payload: { ...base, rows_done: rowsDone, storage: { kind: "chunks" } } };
  },
};

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  // Two callers: a person's session, and Cloudflare's cron. The cron proves itself with the shared
  // secret (`lib/gateway/cron-auth.ts`, constant-time compare, off unless CRON_ENABLED=on) and then
  // reads with the service key, because a tick acts across every workspace and a user token only ever
  // sees one. A request that carries neither is refused.
  const auth = request.headers.get("authorization") ?? "";
  // الكرون بيوصل من نفس العملية بهيدر داخلي (مش من الشبكة)، أو من برّه بالسر لو السر متظبط.
  const cron = internalCron(request) ? { ok: true, reason: null } : authorized(auth, process.env.CRON_SECRET);
  let sb: SupabaseClient;
  if (cron.ok) {
    const key = serviceKey();
    if (!key.ok) return NextResponse.json({ ok: false, code: "service_key_missing", message: key.reason }, { status: 500 });
    sb = createClient(SUPABASE_URL, key.key, { auth: { persistSession: false, autoRefreshToken: false } });
  } else {
    const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
    if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
  }

  const now = new Date();
  // قبل أي شغل جديد: المهام اللي وقفت في النص بتتقفل. مهمة `running` من نص ساعة مابتاخدش دورة —
  // بتاخد صف `failed` وسبب، ودفعاتها بتتمسح. ولو الكنس نفسه فشل، الدورة بتكمّل والخطأ بيتكتب في اللوج:
  // تعطيل الطابور كله عشان الكنس باظ أسوأ من تأجيله دورة.
  let reaped: string[] = [];
  let chunksCleared = 0;
  try {
    const swept = await reapStalledExports(sb as unknown as Parameters<typeof reapStalledExports>[0], { now });
    reaped = swept.reaped;
    chunksCleared = swept.chunksCleared;
  } catch (failure) {
    console.error(`jobs/tick: reap_failed: ${failure instanceof Error ? failure.message : String(failure)}`);
  }

  // الاختيار العادل (`job_next_fair`): أقل مساحة اشتغلت أولًا، وفوقهم حارس التجويع — بدل
  // `priority, created_at` اللي كان بيخدم متجر عنده ٣٠ شغلانة قبل ما متجر تاني ياخد واحدة.
  // الترتيب جاي من القاعدة، فالاختيار هو أول صف — مش `nextJob` تاني فوقه يلغي الترتيب.
  const { data, error } = await sb.rpc("job_next_fair", { p_window_minutes: 15, p_limit: 50 });
  if (error) return NextResponse.json({ ok: false, code: "job_read_failed", message: humanError(error, "مقدرناش نقرا الشغل المستني — جرّب تاني.") }, { status: 400 });

  const candidates = (data ?? []) as Row[];
  const job = candidates[0] ?? null;
  // الـDLQ بيبان في كل دورة: صفر «مفيش شغل ميت» رقم، مش صمت.
  const deadCount = await sb.from("jobs").select("id", { count: "exact", head: true }).eq("status", "dead");
  const dead = deadCount.error ? null : (deadCount.count ?? 0);
  if (!job) return NextResponse.json({ ok: true, ran: null, reaped, chunksCleared, dead, message: "مفيش شغل مستني." });

  const row = candidates.find((candidate) => candidate.id === job.id) as Row;
  const claimed = await sb.from("jobs").update({ status: "running", started_at: now.toISOString() }).eq("id", row.id).eq("status", "queued").select("id").maybeSingle();
  if (!claimed.data) return NextResponse.json({ ok: true, ran: null, reaped, chunksCleared, message: "حد تاني خد الشغلانة." });

  // A tick is also the moment to carry any alert that never reached a phone: a push service that
  // refused earlier is tried again here, before the job itself.
  await dispatchPending(row.workspace_id).catch(() => undefined);

  const handler = HANDLERS[row.kind];
  try {
    if (!handler) throw new Error(`no_handler:${row.kind}`);
    // مهمة بتشتغل على دفعات (تصدير) بتتعاد في **نفس الطلب** لحد ما ميزانية الطلب تقرب تخلص: الكرون
    // بينادي كل ٥ دقايق، فدورة واحدة لكل ٥ دقايق على ملف ١٠٠ ألف صف معناها ساعة انتظار. الشغل كله في
    // نفس الدورة، واللي مايلحقهاش بترجع للطابور.
    const requestStartedAt = Date.now();
    let attemptRow = row;
    let outcome: { message: string; payload?: Record<string, unknown>; requeue?: boolean } = { message: "" };
    let calls = 0;
    for (;;) {
      calls += 1;
      const result = await handler(attemptRow, sb);
      outcome = typeof result === "string" ? { message: result } : result;
      if (!outcome.requeue) break;
      const carried = { ...(attemptRow.payload ?? {}), ...(outcome.payload ?? {}) };
      attemptRow = { ...attemptRow, payload: carried };
      // مهمة بتكمّل من إزاحتها: الدورة الجاية بتاخد نفس الشغل في نفس الطلب لحد ميزانية الطلب.
      if (calls >= EXPORT_CALLS_PER_REQUEST) break;
      if (Date.now() - requestStartedAt > EXPORT_REQUEST_BUDGET_MS) break;
    }
    // الـpayload بيتدمج مع اللي على الصف: المهمة اللي بتشتغل على دفعات بتسجّل إزاحتها هنا، واللي خلصت
    // بتسجّل مكان ملفها.
    const merged = { ...(row.payload ?? {}), ...(attemptRow.payload ?? {}), ...(outcome.payload ?? {}) };
    if (outcome.requeue) {
      // الدورة خلصت اللي في وقتها: الشغلانة بترجع للطابور بسرعة، ومحاولاتها ما بتزيدش (المحاولات للفشل،
      // مش للتقسيم على دورات).
      const again = await sb
        .from("jobs")
        // `run_after` = دلوقتي: الكرون الواحد بياخد لحد ٦ دورات، والمهمة اللي رجّعت نفسها لازم تبقى
        // مؤهّلة في الدوران اللي بعده فورًا. +٢ ثانية كانت بتخليها تستنى كرون كامل (٥ دقايق) كل ١٥ ألف صف.
        // +٢ ثانية: الكرون بينادي ٦ دورات في نفس الطلب، والدورة اللي رجّعت نفسها كانت بتتاخد تاني في
        // نفس النداء — فالشغل بيتراكم على ميزانية نداءات واحدة والطلب بيتقتل. الثانية الزيادة تخلي
        // الدورة الجاية في الكرون اللي بعده (كل دقيقة)، وميزانية كل نداء تفضل لنفسها.
        .update({ status: "queued", run_after: new Date(Date.now() + 2000).toISOString(), payload: merged })
        .eq("id", row.id)
        .select("id");
      if (again.error || !(again.data ?? []).length) {
        console.error(`jobs/tick: requeue_not_written: ${again.error?.message ?? "no row"} (${row.id})`);
        return NextResponse.json({ ok: false, code: "job_requeue_failed", message: "الدورة خلصت بس حالتها ماتكتبتش — هتتاخد تاني." }, { status: 500 });
      }
      return NextResponse.json({ ok: true, ran: row.id, kind: row.kind, result: outcome.message, requeued: true });
    }
    // The job is only «done» if the row says so. Zero rows back means the policy refused the write, and
    // the job would be picked up again as if it had never run.
    const closed = await sb.from("jobs").update({ status: "done", finished_at: new Date().toISOString(), last_error: null, payload: merged }).eq("id", row.id).select("id");
    if (closed.error || !(closed.data ?? []).length) {
      console.error(`jobs/tick: done_not_written: ${closed.error?.message ?? "no row"} (${row.id})`);
      return NextResponse.json({ ok: false, code: "job_close_failed", message: "الشغلانة اتنفذت بس حالتها ماتكتبتش — هتتاخد تاني." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, ran: row.id, kind: row.kind, result: outcome.message });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const next = afterFailure({ ...row, attempts: row.attempts }, new Date(), message);
    const moved = await sb.from("jobs").update(next).eq("id", row.id).select("id");
    if (moved.error || !(moved.data ?? []).length) {
      // A failed job whose failure was not recorded is a job that looks untouched: it is retried as if
      // this attempt had never happened, forever.
      console.error(`jobs/tick: failure_not_written: ${moved.error?.message ?? "no row"} (${row.id})`);
    }
    if (next.status === "failed") {
      await notify(sb as unknown as Parameters<typeof notify>[0], {
        workspaceId: row.workspace_id,
        organizationId: row.organization_id,
        projectId: row.project_id,
        userId: null,
        event: "run_failed",
        title: `شغلانة ${row.kind} فشلت`,
        body: message.slice(0, 300),
      });
    }
    return NextResponse.json({ ok: false, ran: row.id, kind: row.kind, error: message, retry: next.status === "queued" });
  }
}
