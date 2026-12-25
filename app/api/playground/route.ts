// One prompt, one call, one recorded result.
//
// This is the playground behind the rule that a prompt change is a change to be measured, not a
// feeling: every run is stored with its model, its tokens and its duration, so two prompts can be
// compared later without trusting memory.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { isQuotaError } from "../../../lib/ai/limits";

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

  let cfAi: CloudflareAiBinding | undefined;
  try {
    const ctx = (globalThis as unknown as { __env__?: { AI?: CloudflareAiBinding } }).__env__;
    if (ctx?.AI && typeof ctx.AI.run === "function") cfAi = ctx.AI;
  } catch {
    cfAi = undefined;
  }

  const provider = createProvider(process.env, cfAi);
  const started = Date.now();
  let text = "";
  let tokensIn = 0;
  let tokensOut = 0;
  try {
    const result = await provider.generate({ system: prompt, prompt: "", maxTokens: body.maxTokens ?? 512 });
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
  if (body.projectId) {
    const project = await sb.from("projects").select("workspace_id,organization_id").eq("id", body.projectId).maybeSingle();
    if (project.data) {
      const inserted = await sb
        .from("prompt_runs")
        .insert({
          workspace_id: project.data.workspace_id as string,
          organization_id: project.data.organization_id as string,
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
  }

  return NextResponse.json({ ok: true, text, model: provider.key, tokensIn, tokensOut, durationMs, stored });
}
