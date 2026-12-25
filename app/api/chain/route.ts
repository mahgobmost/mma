// One step of the fourteen, run as the nine stages, delivered as version two.
//
// A step reads the steps above it and refuses to start if any is missing, by name. The draft is
// critiqued, the critique must name a weakness and the changes that answer it, and the text that
// gets stored is the rewrite — v2 — with the critique and improvements kept beside it.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { isQuotaError } from "../../../lib/ai/limits";
import { STEPS, buildStepPrompt, missingPrerequisites, type StepKey } from "../../../lib/chain/steps";
import { critiquePrompt, hasRequiredSections, improvePrompt, parseCritique } from "../../../lib/chain/workflow";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let body: { projectId?: string; step?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const projectId = String(body.projectId ?? "").trim();
  const step = String(body.step ?? "").trim() as StepKey;
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });
  const def = STEPS.find((s) => s.key === step);
  if (!def) return NextResponse.json({ ok: false, code: "unknown_step", message: `الخطوة لازم تكون واحدة من: ${STEPS.map((s) => s.key).join(" · ")}` }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const project = await sb.from("projects").select("id,product_name,workspace_id,organization_id").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) return NextResponse.json({ ok: false, code: "project_read_failed", message: project.error.message }, { status: 400 });
  if (!project.data) return NextResponse.json({ ok: false, code: "project_not_found" }, { status: 404 });
  const row = project.data as { product_name: string | null; workspace_id: string; organization_id: string };

  const [runsRead, brainRead] = await Promise.all([
    sb.from("chain_runs").select("step,body,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(80),
    sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", projectId).is("deleted_at", null),
  ]);
  if (runsRead.error) return NextResponse.json({ ok: false, code: "chain_read_failed", message: runsRead.error.message }, { status: 400 });
  if (brainRead.error) return NextResponse.json({ ok: false, code: "brain_read_failed", message: brainRead.error.message }, { status: 400 });

  const latest = new Map<StepKey, string>();
  for (const r of (runsRead.data ?? []) as Array<{ step: StepKey; body: string }>) {
    if (!latest.has(r.step) && String(r.body ?? "").trim()) latest.set(r.step, r.body);
  }
  const missing = missingPrerequisites(step, Array.from(latest.keys()));
  if (missing.length) {
    return NextResponse.json({ ok: false, code: "missing_prerequisites", missing, message: `الخطوة دي بتقرا اللي قبلها — ناقص: ${missing.join(" · ")}` }, { status: 409 });
  }

  const evidence = STEPS.filter((s) => latest.has(s.key)).map((s) => ({ step: s.key, text: latest.get(s.key)! }));
  const brain = ((brainRead.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown }>)
    .map((b) => ({ field: `${b.section_key}.${b.field_key}`, value: typeof b.value === "string" ? b.value : JSON.stringify(b.value ?? "") }))
    .filter((b) => b.value.trim() && b.value !== "null");

  let cfAi: CloudflareAiBinding | undefined;
  try {
    const ctx = (globalThis as unknown as { __env__?: { AI?: CloudflareAiBinding } }).__env__;
    if (ctx?.AI && typeof ctx.AI.run === "function") cfAi = ctx.AI;
  } catch {
    cfAi = undefined;
  }
  const provider = createProvider(process.env, cfAi);
  const call = async (system: string, prompt: string, maxTokens: number): Promise<string> => {
    const result = await provider.generate({ system, prompt, maxTokens });
    return result.text.trim();
  };

  const base = buildStepPrompt(def, evidence, brain, String(row.product_name ?? ""));
  let draft = "";
  try {
    draft = await call(base.system, base.prompt, 1600);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 400 });
    if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_exhausted", message }, { status: 409 });
    return NextResponse.json({ ok: false, code: "model_error", message: message.slice(0, 300) }, { status: 502 });
  }
  if (!draft) return NextResponse.json({ ok: false, code: "empty_draft" }, { status: 502 });

  const critiqueText = critiquePrompt(def.title, draft);
  let critique = parseCritique(await call(critiqueText.system, critiqueText.prompt, 700));
  if (!critique) {
    // One more try, because a step with no critique has not finished — it has stopped.
    critique = parseCritique(await call(critiqueText.system, critiqueText.prompt, 700));
  }
  if (!critique) {
    return NextResponse.json({ ok: false, code: "no_critique", message: "الموديل مرجّعش نقد صالح — والخطوة مش بتتسلم من غير نقد.", draft: draft.slice(0, 1200) }, { status: 502 });
  }

  const improved = improvePrompt(def.title, draft, critique);
  const v2 = await call(improved.system, improved.prompt, 1800);
  if (!v2) return NextResponse.json({ ok: false, code: "empty_v2" }, { status: 502 });

  const sections = hasRequiredSections(v2);
  if (!sections.risks || !sections.missing) {
    return NextResponse.json({
      ok: false,
      code: "missing_sections",
      message: `النسخة التانية ناقصة: ${!sections.risks ? "قسم المخاطر" : ""} ${!sections.missing ? "قسم المعلومات الناقصة" : ""}`.trim(),
      critique: critique.critique,
      improvements: critique.improvements,
      text: v2.slice(0, 2000),
    }, { status: 502 });
  }

  const stored = await sb.from("chain_runs").insert({
    workspace_id: row.workspace_id,
    organization_id: row.organization_id,
    project_id: projectId,
    step,
    body: v2.slice(0, 12000),
    critique: critique.critique,
    improvements: critique.improvements,
    version: 2,
    read_steps: evidence.length,
    model: provider.key,
  });
  if (stored.error) {
    return NextResponse.json({ ok: false, code: "store_failed", message: stored.error.message, text: v2.slice(0, 1200) }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    step,
    title: def.title,
    version: 2,
    read_steps: evidence.length,
    critique: critique.critique,
    improvements: critique.improvements,
    risks_section: sections.risks,
    missing_section: sections.missing,
    text: v2.slice(0, 4000),
    draft_chars: draft.length,
    v2_chars: v2.length,
    model: provider.key,
  });
}
