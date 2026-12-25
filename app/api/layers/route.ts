// Running one layer of the six, with the layers above it as its context.
//
// A layer's output is stored in the brain as an inference under `strategy.layer_<key>`, so the
// next layer can read it and a reader can see what each layer stood on. Asking for a layer
// before its predecessors exist is refused by name.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { isQuotaError } from "../../../lib/ai/limits";
import { LAYERS, buildLayerPrompt, missingPrerequisites, type LayerKey } from "../../../lib/layers/pipeline";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let body: { projectId?: string; layer?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const projectId = String(body.projectId ?? "").trim();
  const layer = String(body.layer ?? "").trim() as LayerKey;
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });
  if (!LAYERS.some((l) => l.key === layer)) {
    return NextResponse.json({ ok: false, code: "unknown_layer", message: `الطبقة لازم تكون واحدة من: ${LAYERS.map((l) => l.key).join(" · ")}` }, { status: 400 });
  }

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const project = await sb.from("projects").select("id,product_name").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) return NextResponse.json({ ok: false, code: "project_read_failed", message: project.error.message }, { status: 400 });
  if (!project.data) return NextResponse.json({ ok: false, code: "project_not_found" }, { status: 404 });

  const [brainRead, layerRead] = await Promise.all([
    sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", projectId).is("deleted_at", null),
    sb.from("brand_brain_fields").select("field_key,value").eq("project_id", projectId).eq("section_key", "strategy").like("field_key", "layer_%").is("deleted_at", null),
  ]);
  if (brainRead.error) return NextResponse.json({ ok: false, code: "brain_read_failed", message: brainRead.error.message }, { status: 400 });
  if (layerRead.error) return NextResponse.json({ ok: false, code: "layers_read_failed", message: layerRead.error.message }, { status: 400 });

  const done = ((layerRead.data ?? []) as Array<{ field_key: string; value: unknown }>)
    .filter((row) => String(row.value ?? "").trim())
    .map((row) => row.field_key.replace("layer_", "") as LayerKey);
  const missing = missingPrerequisites(layer, done);
  if (missing.length) {
    return NextResponse.json({ ok: false, code: "missing_prerequisites", missing, message: `الطبقة دي بتقرا اللي قبلها — ناقص: ${missing.join(" · ")}` }, { status: 409 });
  }

  const brain = ((brainRead.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown }>)
    .map((row) => ({ field: `${row.section_key}.${row.field_key}`, value: typeof row.value === "string" ? row.value : JSON.stringify(row.value ?? "") }))
    .filter((row) => row.value.trim() && row.value !== "null");
  const evidence = ((layerRead.data ?? []) as Array<{ field_key: string; value: unknown }>).map((row) => ({
    layer: row.field_key.replace("layer_", "") as LayerKey,
    text: typeof row.value === "string" ? row.value : JSON.stringify(row.value ?? ""),
  }));

  let cfAi: CloudflareAiBinding | undefined;
  try {
    const ctx = (globalThis as unknown as { __env__?: { AI?: CloudflareAiBinding } }).__env__;
    if (ctx?.AI && typeof ctx.AI.run === "function") cfAi = ctx.AI;
  } catch {
    cfAi = undefined;
  }

  const provider = createProvider(process.env, cfAi);
  const { system, prompt } = buildLayerPrompt(layer, evidence, brain, String((project.data as { product_name: string | null }).product_name ?? ""));

  let text = "";
  try {
    const result = await provider.generate({ system, prompt, maxTokens: 1200 });
    text = result.text.trim();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 400 });
    if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_exhausted", message }, { status: 409 });
    return NextResponse.json({ ok: false, code: "model_error", message: message.slice(0, 300) }, { status: 502 });
  }
  if (!text) return NextResponse.json({ ok: false, code: "empty_answer", message: "الموديل رجّع رد فاضي." }, { status: 502 });

  const { error: writeError } = await sb.rpc("bb_write", {
    p_project: projectId,
    p_section: "strategy",
    p_field: `layer_${layer}`,
    p_item: "default",
    p_value: text.slice(0, 12000),
    p_tag: "INFERENCE",
    p_source: `طبقة «${LAYERS.find((l) => l.key === layer)?.title ?? layer}» — مخرج مولّد من أدلة البرين والطبقات اللي قبلها`,
    p_confidence: "medium",
    p_reason: `طبقة من الست · قرأت ${evidence.length} طبقة قبلها و${brain.length} دليل`,
    p_author: "ai",
  });
  // The output is returned either way. A brain write that the catalogue refuses is reported as
  // a warning, not as a failed layer: the work was done, and hiding it would lose the text.
  return NextResponse.json({
    ok: true,
    layer,
    text: text.slice(0, 6000),
    read_layers: evidence.length,
    evidence: brain.length,
    model: provider.key,
    stored: !writeError,
    warning: writeError ? `المخرج اترجع بس ماتخزنش في البرين: ${writeError.message}` : undefined,
  });
}
