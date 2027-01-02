// One prompt, one call, one recorded result.
//
// This is the playground behind the rule that a prompt change is a change to be measured, not a
// feeling: every run is stored with its model, its tokens and its duration, so two prompts can be
// compared later without trusting memory.
import { requireEditor } from "../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { aiBinding } from "../../../lib/ai/binding";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { clampMaxTokens, DEFAULT_OUTPUT_TOKENS, isQuotaError } from "../../../lib/ai/limits";
import { issueSpendPermit, REFUSAL_STATUS } from "../../../lib/ai/spend";
import { recordUsage } from "../../../lib/ai/usage";
import { cookieWorkspace, resolveWorkspace } from "../../../lib/api/workspace-choice";
import { readAllowance } from "@/lib/org/quota";
import { refusalStatus } from "@/lib/org/quota";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: { prompt?: string; projectId?: string; agentKey?: string; maxTokens?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const prompt = body.prompt?.trim();
  if (!prompt) return NextResponse.json({ ok: false, code: "missing_prompt", message: "اكتب البرومت الأول." }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Whose allowance this call spends. The memberships are the caller's own — the query used to have no
  // `user_id` at all, so the first membership in the table (another merchant's) could pay for this call.
  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  const memberRows = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  if (memberRows.error) {
    return NextResponse.json(
      { ok: false, code: "membership_read_failed", message: "مقدرناش نتأكد من عضويتك، ومش هنصرف نداء من غير ما نعرف على مين يتحسب." },
      { status: 500 },
    );
  }
  const memberships = ((memberRows.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>).map((row) => ({
    workspaceId: String(row.workspace_id ?? ""),
    role: String(row.role ?? ""),
  }));

  let workspaceId = "";
  let organizationId = "";
  let projectChecked = false;
  if (body.projectId) {
    // A project named by the browser is read, then checked: a project in a shop the caller cannot edit
    // would spend that shop's allowance for a call it never asked for.
    const project = await sb.from("projects").select("workspace_id,organization_id").eq("id", body.projectId).maybeSingle();
    if (project.error) {
      return NextResponse.json(
        { ok: false, code: "project_read_failed", message: "مقدرناش نقرا المشروع، ومش هنصرف نداء على مساحة مش معروفة." },
        { status: 500 },
      );
    }
    const projectRow = project.data as { workspace_id?: string | null; organization_id?: string | null } | null;
    const inProject = String(projectRow?.workspace_id ?? "");
    if (!inProject || !resolveWorkspace({ explicit: inProject, memberships }).ok) {
      return NextResponse.json({ ok: false, code: "project_forbidden", message: "المشروع ده مش في مساحة من حقك تشتغل فيها." }, { status: 403 });
    }
    workspaceId = inProject;
    organizationId = String(projectRow?.organization_id ?? "");
    projectChecked = true;
  } else {
    const resolved = resolveWorkspace({
      explicit: request.headers.get("x-workspace-id"),
      cookie: cookieWorkspace(request.headers.get("cookie")),
      memberships,
    });
    if (!resolved.ok) return NextResponse.json({ ok: false, code: resolved.code, message: resolved.message }, { status: resolved.status });
    workspaceId = resolved.workspaceId;
    const space = await sb.from("workspaces").select("organization_id").eq("id", workspaceId).maybeSingle();
    organizationId = String((space.data as { organization_id?: string | null } | null)?.organization_id ?? "");
  }
  if (!workspaceId) {
    return NextResponse.json(
      { ok: false, code: "no_workspace", message: "مفيش مساحة عمل على حسابك — النداء مش هيتحسب على حد، فمش هيتصرف." },
      { status: 400 },
    );
  }

  // نداء الموديل بيتصرف من رصيد المساحة — والعضو المشاهد مابيصرفش.
  {
    const allowed = await requireEditor(request, workspaceId);
    if (!allowed.ok) return allowed.response;
  }

  // The two ceilings, read before the model is asked: the day's count for this workspace and the
  // organization's month. A spent allowance is a sentence here, not the provider's 429 three
  // seconds later.
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const today = await sb
    .from("prompt_runs")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .gte("created_at", dayStart.toISOString());
  if (today.error) {
    return NextResponse.json(
      { ok: false, code: "usage_read_failed", message: "مقدرناش نقرا عدّاد اليوم، فمش هنصرف نداء من غير ما نعرف الباقي." },
      { status: 500 },
    );
  }
  // The remaining allowance, from the one function that answers it. The budget and the spend are the
  // owner's numbers now (`0191`); a member learns how much is left and nothing else, and a `null` is
  // confirmed against the membership before it is read as «no ceiling».
  const allowance = await readAllowance(sb as never, organizationId);
  if (allowance.state === "refused") {
    return NextResponse.json({ ok: false, code: allowance.code, message: allowance.message }, { status: refusalStatus(allowance.code) });
  }
  const gate = issueSpendPermit({
    requestsToday: today.count ?? 0,
    // «Left» as the two numbers the gate reads: a ceiling equal to what is left, and nothing spent against it.
    budget: allowance.budget,
    record: (usage) => recordUsage(sb as never, { organizationId, workspaceId, ...usage }),
  });
  if (!gate.ok) return NextResponse.json({ ok: false, ...gate.refusal }, { status: REFUSAL_STATUS });

  let cfAi: CloudflareAiBinding | undefined;
  // The binding is on the request's Cloudflare context, never on a global the worker does not set.
  cfAi = (await aiBinding()) ?? undefined;

  const provider = createProvider(process.env, cfAi);
  const started = Date.now();
  let text = "";
  let tokensIn = 0;
  let tokensOut = 0;
  // The cap comes from the client, so the client does not get to choose it: `clampMaxTokens` holds
  // it to the ceiling this code already asks for and the provider holds it again.
  const maxTokens = clampMaxTokens(body.maxTokens, DEFAULT_OUTPUT_TOKENS);
  try {
    const result = await provider.generate({ system: prompt, prompt: "", maxTokens }, gate.permit);
    text = result.text;
    tokensIn = result.tokensIn;
    tokensOut = result.tokensOut;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 400 });
    if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_exhausted", message }, { status: 409 });
    return NextResponse.json({ ok: false, code: "model_error", message: message.slice(0, 300) }, { status: 502 });
  }
  const durationMs = Date.now() - started;

  // A run that is not stored is a run nobody can compare against. If the write fails, the text is
  // still returned — losing the answer over a bookkeeping row would be the worse trade.
  // Every call is recorded, whether or not it was made against a project. The screen promises it in
  // those words — «كل نداء بيتسجل» — and the table's `project_id` is nullable, so a run outside a project
  // is still a run. Storing only project runs is why the list stayed at zero while the calls worked.
  let stored: string | null = null;
  let storedError: string | null = null;
  if (!organizationId) {
    // `organization_id` is NOT NULL: a row without it is refused, and a refused insert answers with no
    // row and no error. Said out loud rather than pretended.
    storedError = "النداء ماتسجلش: مفيش مؤسسة مربوطة بالمساحة.";
    console.error("playground: run not stored, workspace has no organization", { workspaceId });
  } else {
    const inserted = await sb
      .from("prompt_runs")
      .insert({
        workspace_id: workspaceId,
        organization_id: organizationId,
        project_id: body.projectId && projectChecked ? body.projectId : null,
        agent_key: body.agentKey?.trim() || null,
        prompt_text: prompt,
        model: provider.key,
        output_text: text,
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        duration_ms: durationMs,
      })
      .select("id")
      .maybeSingle();
    stored = inserted.data?.id ?? null;
    if (inserted.error || !stored) {
      storedError = inserted.error ? inserted.error.message : "الصف مارجعش — الكتابة اترفضت بصمت.";
      console.error("playground: run not stored", storedError, { workspaceId, projectId: body.projectId ?? null });
    }
  }

  return NextResponse.json({ ok: true, text, model: provider.key, tokensIn, tokensOut, durationMs, stored, storedError });
}
