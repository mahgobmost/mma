// What each provider answers, on its own.
//
// The chain hides a dead key: when Gemini refuses and Groq answers, the stage succeeds and nobody
// learns that half the calls are being paid for by the backup. This endpoint asks every configured
// provider separately with the smallest possible request and reports what came back, in the
// provider's own words. It is a diagnostic, not a feature: nothing is written and nothing is spent
// beyond one short call per provider.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { providerCandidates, type CloudflareAiBinding } from "../../../../lib/ai/provider";
import { issueSpendPermit, REFUSAL_STATUS } from "../../../../lib/ai/spend";
import { requestsToday } from "../../../../lib/ai/requests-today";
import { readAllowance } from "../../../../lib/org/quota";
import { refusalStatus } from "../../../../lib/org/quota";
import { activeWorkspaceFor } from "../../../../lib/workspaces/server";

export const dynamic = "force-dynamic";

type Check = { provider: string; model: string; ok: boolean; ms: number; answer?: string; error?: string };

function modelName(provider: string, env: Record<string, string | undefined>): string {
  if (provider === "openai_compatible") return env.AI_MODEL?.trim() || "gemini-3.5-flash-lite";
  if (provider === "groq") return env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b";
  if (provider === "cloudflare_ai") return env.CLOUDFLARE_AI_MODEL?.trim() || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  if (provider === "claude") return "claude";
  return "—";
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });

  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  // The caller has to be a real signed-in person; the check spends a model call per provider.
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  // The client already carries the caller's token in its header, which is how every other route
  // reads the signed-in person; passing the token again asked for a session the client did not have.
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
  // فحص البرومبت بيتسجل في `prompt_runs` على المساحة (وبيتصرف من رصيدها) — تعديل، مش قراية.
  if (space.id) {
    const allowed = await requireEditor(request, space.id);
    if (!allowed.ok) return allowed.response;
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
  const organizationId = String((org.data as { organization_id?: string | null } | null)?.organization_id ?? "");
  const allowance = await readAllowance(sb as never, organizationId);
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


  // The Workers AI binding is only reachable from the runtime, exactly as the run route reads it.
  let cfAi: CloudflareAiBinding | undefined;
  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    // The binding is optional and typed loosely by the adapter, exactly as the run route reads it.
    const ctx = getCloudflareContext() as unknown as { env?: { AI?: CloudflareAiBinding } } | undefined;
    const binding = ctx?.env?.AI;
    if (binding && typeof binding.run === "function") cfAi = binding;
  } catch {
    cfAi = undefined;
  }

  const candidates = providerCandidates(process.env, cfAi);
  if (candidates.length === 0) {
    return NextResponse.json({ ok: false, code: "no_provider", message: "مفيش أي مزوّد متظبط: مفيش مفتاح ولا Workers AI." }, { status: 409 });
  }

  const checks: Check[] = [];
  for (const [index, provider] of candidates.entries()) {
    const started = Date.now();
    try {
      // One permit per candidate. A single permit for the whole loop let one request make as many calls as
      // there are providers — the counter moved by one while three calls were paid for.
      const each = issueSpendPermit({ requestsToday: today.count + index, budget: allowance.budget });
      if (!each.ok) {
        checks.push({ provider: provider.key, model: modelName(provider.key, process.env), ok: false, error: each.refusal.message, ms: 0 });
        continue;
      }
      const out = await provider.generate({ system: "أجب بكلمة واحدة فقط.", prompt: "قول: تم" }, each.permit);
      checks.push({
        provider: provider.key,
        model: modelName(provider.key, process.env),
        ok: out.text.trim().length > 0,
        ms: Date.now() - started,
        answer: out.text.trim().slice(0, 60),
      });
    } catch (err) {
      checks.push({
        provider: provider.key,
        model: modelName(provider.key, process.env),
        ok: false,
        ms: Date.now() - started,
        error: (err instanceof Error ? err.message : String(err)).slice(0, 400),
      });
    }
  }

  // النداءات دي بتتصرف فعلًا (مفاتيح المؤسسة، ومزوّدين بيتحاسبوا بالنداء)، والعدّاد اليومي بيقرا
  // `stage_calls` + `prompt_runs` — مش `usage`. من غير السطر ده الراوت بيعدّي على البوّابة وبيصرف
  // بلا ما العدّاد يشوفه، فأي حلقة عليه مالهاش سقف. كل نداء بيتسجل صف.
  let recorded = true;
  if (organizationId) {
    const rows = checks.map((check) => ({
      workspace_id: space.id,
      organization_id: organizationId,
      project_id: null,
      agent_key: null,
      prompt_text: "فحص مزوّد من شاشة التشخيص",
      model: check.model,
      output_text: check.ok ? (check.answer ?? "تم") : (check.error ?? "فشل"),
      tokens_in: 0,
      tokens_out: 0,
    }));
    if (rows.length) {
      const written = await sb.from("prompt_runs").insert(rows).select("id");
      if (written.error) {
        recorded = false;
        console.error("[ai/check] النداءات ماتسجلتش في عدّاد اليوم", written.error.message);
      }
    }
  } else {
    recorded = false;
  }

  const working = checks.filter((c) => c.ok).map((c) => c.provider);
  return NextResponse.json({ ok: working.length > 0, checked: checks.length, working, checks, recorded });
}
