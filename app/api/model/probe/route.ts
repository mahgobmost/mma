// One model call, returned as the provider answered it.
//
// The point is to see the truth: which provider answered, how long it took, and the first line of
// what it said. A refused key is reported with its status, never softened into "no answer".
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../../../../lib/config";
import { createProvider, NoModelKeyError } from "../../../../lib/ai/provider";
import { isQuotaError } from "../../../../lib/ai/limits";
import { issueSpendPermit, REFUSAL_STATUS } from "../../../../lib/ai/spend";
import { requestsToday } from "../../../../lib/ai/requests-today";
import { readAllowance } from "../../../../lib/org/quota";
import { refusalStatus } from "../../../../lib/org/quota";
import { activeWorkspaceFor } from "../../../../lib/workspaces/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  }
  // A header that merely starts with «Bearer » is not a session: this route spends a model call (and a
  // search call) per press, so the token has to belong to a real signed-in person before anything runs.
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const me = await sb.auth.getUser();
  if (me.error || !me.data.user) {
    return NextResponse.json({ ok: false, code: "not_authenticated", message: "الجلسة مش صالحة." }, { status: 401 });
  }
  // Every model call is accounted against the organization's month. A cheap diagnostic that skips the
  // allowance turns into an expensive one the moment someone puts it in a loop.
  const space = await activeWorkspaceFor(request, sb);
  if (space.error) {
    return NextResponse.json(
      { ok: false, code: "workspace_read_failed", message: "مقدرناش نعرف مساحة العمل، فمش هنصرف نداء من غير حساب." },
      { status: 500 },
    );
  }
  const org = space.id
    ? await sb.from("workspaces").select("organization_id").eq("id", space.id).maybeSingle()
    : { data: null, error: null };
  if (org.error) {
    return NextResponse.json(
      { ok: false, code: "workspace_read_failed", message: "مقدرناش نعرف مساحة العمل، فمش هنصرف نداء من غير حساب." },
      { status: 500 },
    );
  }
  const allowance = await readAllowance(
    sb as never,
    String((org.data as { organization_id?: string | null } | null)?.organization_id ?? ""),
  );
  if (allowance.state === "refused") {
    return NextResponse.json({ ok: false, code: allowance.code, message: allowance.message }, { status: refusalStatus(allowance.code) });
  }
  if (!space.id) {
    return NextResponse.json(
      { ok: false, code: "no_workspace", message: "مفيش مساحة عمل محددة، فمش هنصرف نداء مش محسوب على حد." },
      { status: 409 },
    );
  }
  const today = await requestsToday(sb as never, space.id);
  if (today.error) {
    return NextResponse.json(
      { ok: false, code: "usage_read_failed", message: "مقدرناش نقرا عدّاد اليوم، فمش هنصرف نداء من غير ما نعرف الباقي." },
      { status: 500 },
    );
  }
  // The permit is the gate's answer, and `provider.generate` refuses to run without one — the
  // diagnostics passed `requestsToday: 0` for a year, which is a counter that can never refuse.
  const gate = issueSpendPermit({ requestsToday: today.count, budget: allowance.budget });
  if (!gate.ok) return NextResponse.json({ ok: false, ...gate.refusal }, { status: REFUSAL_STATUS });


  let body: { prompt?: string; maxTokens?: number; only?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }

  // `only: "groq"` proves the fallback provider on its own, without the primary answering first.
  const env = body.only === "groq" ? { ...process.env, AI_API_KEY: "" } : process.env;
  const provider = createProvider(env);
  const started = Date.now();
  try {
    const result = await provider.generate({
      system: "جاوب في سطر واحد بالعامية المصرية.",
      prompt: String(body.prompt ?? "قول تمام بس"),
      maxTokens: Math.max(16, Math.min(200, Number(body.maxTokens ?? 40))),
    }, gate.permit);
    return NextResponse.json({
      ok: Boolean(result.text.trim()),
      provider: result.provider,
      chain: provider.key,
      ms: Date.now() - started,
      tokens_in: result.tokensIn,
      tokens_out: result.tokensOut,
      text: result.text.slice(0, 400),
      keys_present: {
        ai: Boolean((process.env.AI_API_KEY ?? "").trim()),
        groq: Boolean((process.env.GROQ_API_KEY ?? "").trim()),
        anthropic: Boolean((process.env.ANTHROPIC_API_KEY ?? "").trim()),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 409 });
    if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_or_exhausted", provider: provider.key, ms: Date.now() - started, message: message.slice(0, 400) }, { status: 409 });
    return NextResponse.json({ ok: false, code: "model_error", provider: provider.key, ms: Date.now() - started, message: message.slice(0, 400) }, { status: 502 });
  }
}
