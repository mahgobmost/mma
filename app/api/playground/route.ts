// One prompt, one call, one recorded result.
//
// This is the playground behind the rule that a prompt change is a change to be measured, not a
// feeling: every run is stored with its model, its tokens and its duration, so two prompts can be
// compared later without trusting memory.
import { NextResponse } from "next/server";
import { aiBinding } from "../../../lib/ai/binding";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { clampMaxTokens, DEFAULT_OUTPUT_TOKENS, isQuotaError } from "../../../lib/ai/limits";
import { callRefusal, REFUSAL_STATUS } from "../../../lib/ai/spend";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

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

  // Whose allowance this call spends: the project's workspace when the request names a project the
  // caller can read, and otherwise the workspace the caller belongs to. A call nobody can attribute
  // is a call nobody counts, and the count is the whole guard.
  const project = body.projectId
    ? await sb.from("projects").select("workspace_id,organization_id").eq("id", body.projectId).maybeSingle()
    : null;
  if (project?.error) {
    return NextResponse.json(
      { ok: false, code: "project_read_failed", message: "مقدرناش نقرا المشروع، ومش هنصرف نداء على مساحة مش معروفة." },
      { status: 500 },
    );
  }
  const projectRow = project?.data as { workspace_id?: string | null; organization_id?: string | null } | undefined;
  let workspaceId = String(projectRow?.workspace_id ?? "");
  let organizationId = String(projectRow?.organization_id ?? "");
  if (!workspaceId) {
    const member = await sb.from("memberships").select("workspace_id").is("deleted_at", null).limit(1).maybeSingle();
    if (member.error) {
      return NextResponse.json(
        { ok: false, code: "membership_read_failed", message: "مقدرناش نتأكد من عضويتك، ومش هنصرف نداء من غير ما نعرف على مين يتحسب." },
        { status: 500 },
      );
    }
    workspaceId = String((member.data as { workspace_id?: string | null } | null)?.workspace_id ?? "");
    if (workspaceId) {
      const space = await sb.from("workspaces").select("organization_id").eq("id", workspaceId).maybeSingle();
      organizationId = String((space.data as { organization_id?: string | null } | null)?.organization_id ?? "");
    }
  }
  if (!workspaceId) {
    return NextResponse.json(
      { ok: false, code: "no_workspace", message: "مفيش مساحة عمل على حسابك — النداء مش هيتحسب على حد، فمش هيتصرف." },
      { status: 400 },
    );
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
  const settings = organizationId
    ? await sb.from("organization_settings").select("monthly_token_budget,tokens_used").eq("organization_id", organizationId).maybeSingle()
    : null;
  if (settings?.error) {
    return NextResponse.json(
      { ok: false, code: "budget_read_failed", message: "مقدرناش نقرا سقف ميزانية المنظمة، فمش هنصرف نداء من غيره." },
      { status: 500 },
    );
  }
  const refusal = callRefusal({
    requestsToday: today.count ?? 0,
    budget: (settings?.data as { monthly_token_budget: number | null; tokens_used: number | null } | null) ?? null,
  });
  if (refusal) return NextResponse.json({ ok: false, ...refusal }, { status: REFUSAL_STATUS });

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
    const result = await provider.generate({ system: prompt, prompt: "", maxTokens });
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
  let stored: string | null = null;
  if (body.projectId && projectRow) {
    const inserted = await sb
      .from("prompt_runs")
      .insert({
        workspace_id: workspaceId,
        organization_id: organizationId || null,
        project_id: body.projectId,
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
  }

  return NextResponse.json({ ok: true, text, model: provider.key, tokensIn, tokensOut, durationMs, stored });
}
