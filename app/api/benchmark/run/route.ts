// Running one benchmark case: the model answers, the code scores, the row is kept.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { aiBinding } from "../../../../lib/ai/binding";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../../lib/ai/provider";
import { isQuotaError } from "../../../../lib/ai/limits";
import { issueSpendPermit, REFUSAL_STATUS } from "../../../../lib/ai/spend";
import { readAllowance } from "../../../../lib/org/quota";
import { refusalStatus } from "../../../../lib/org/quota";
import { parseExpectations, scoreOutput } from "../../../../lib/bench/scoring";
import { humanError, humanWriteError } from "../../../../lib/ui/error-text";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: { caseId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  if (!body.caseId) return NextResponse.json({ ok: false, code: "missing_case" }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const benchCase = await sb
    .from("benchmark_cases")
    .select("id,workspace_id,organization_id,kind,name,input,expectations")
    .eq("id", body.caseId)
    .maybeSingle();
  if (benchCase.error) return NextResponse.json({ ok: false, code: "case_read_failed", message: humanError(benchCase.error, "حالة الاختبار ماتقروش — جرّب تحديث الصفحة.") }, { status: 400 });
  if (!benchCase.data) return NextResponse.json({ ok: false, code: "case_not_found" }, { status: 404 });

  // تشغيل الحالة بيتسجل في `benchmark_runs` على مساحة الحالة — تعديل على المساحة.
  {
    const allowed = await requireEditor(request, String(benchCase.data.workspace_id ?? ""));
    if (!allowed.ok) return allowed.response;
  }

  // The two ceilings, read before the model is asked: the day's count for this workspace and the
  // organization's month. A benchmark run spends the same allowance a stage does.
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const today = await sb
    .from("benchmark_runs")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", benchCase.data.workspace_id as string)
    .gte("created_at", dayStart.toISOString());
  if (today.error) {
    return NextResponse.json(
      { ok: false, code: "usage_read_failed", message: "مقدرناش نقرا عدّاد اليوم، فمش هنصرف نداء من غير ما نعرف الباقي." },
      { status: 500 },
    );
  }
  // The allowance from the one function that answers it (`0191`): the budget and the spend are the owner's
  // numbers, and a benchmark run spends the same allowance a stage does. A `null` is confirmed against the
  // membership before it is read as «no ceiling».
  const allowance = await readAllowance(sb as never, String(benchCase.data.organization_id ?? ""));
  if (allowance.state === "refused") {
    return NextResponse.json({ ok: false, code: allowance.code, message: allowance.message }, { status: refusalStatus(allowance.code) });
  }
  const gate = issueSpendPermit({
    requestsToday: today.count ?? 0,
    budget: allowance.budget,
  });
  if (!gate.ok) return NextResponse.json({ ok: false, ...gate.refusal }, { status: REFUSAL_STATUS });

  let cfAi: CloudflareAiBinding | undefined;
  // The binding is on the request's Cloudflare context, never on a global the worker does not set.
  cfAi = (await aiBinding()) ?? undefined;

  const provider = createProvider(process.env, cfAi);
  let text = "";
  try {
    const result = await provider.generate({ system: String(benchCase.data.input), prompt: "", maxTokens: 700 }, gate.permit);
    text = result.text;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: humanError(err, "مفتاح الموديل مش متظبّط.") }, { status: 400 });
    if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_exhausted", message }, { status: 409 });
    return NextResponse.json({ ok: false, code: "model_error", message: message.slice(0, 300) }, { status: 502 });
  }

  const score = scoreOutput(text, parseExpectations(benchCase.data.expectations));
  const previous = await sb
    .from("benchmark_runs")
    .select("score")
    .eq("case_id", body.caseId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  // A failed read is not "no previous run": without the baseline the result reads as the first ever
  // measurement, and nobody can tell whether the change helped.
  if (previous.error) return NextResponse.json({ ok: false, code: "benchmark_read_failed", message: humanError(previous.error, "الدرجة القديمة ماتقروش — التشغيل مش هيتقارن.") }, { status: 500 });
  const previousScore = previous.data ? Number(previous.data.score) : null;

  // The row is the measurement. A benchmark whose result is not stored cannot be compared with the next
  // run, which is the only reason to run it: the write used to be fired and forgotten, so a run that
  // never landed answered «ok» and the screen showed a score the history did not have.
  const recorded = await sb.from("benchmark_runs").insert({
    workspace_id: benchCase.data.workspace_id as string,
    organization_id: benchCase.data.organization_id as string,
    case_id: body.caseId,
    score: score.score,
    passed: score.passed,
    output_text: text.slice(0, 20000),
  }).select("id");
  // A policy that refuses the write answers with no rows and no error, so the error alone is not the
  // test: no row back is the same failed measurement as an error.
  if (recorded.error || !(recorded.data ?? []).length) {
    console.error(`benchmark/run: benchmark_write_failed: ${recorded.error?.message ?? "no row"}`);
    // The score is still in the answer — the model call was paid for — but `ok` is false, because an
    // unrecorded measurement is not a result anyone can use.
    return NextResponse.json(
      {
        ok: false,
        code: "benchmark_write_failed",
        message: "الدرجة اتحسبت بس ماتسجلتش في السجل، فالتشغيل ده مش هيتقارن باللي بعده. جرّب تاني.",
        score,
        previous: previousScore,
      },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true, score, previous: previousScore, text: text.slice(0, 4000), model: provider.key });
}
