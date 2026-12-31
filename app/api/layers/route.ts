// Running one layer of the six, with the layers above it as its context.
//
// A layer's output is a row in `layer_runs`, and the next layer reads those rows: the chain is
// the table, not a brain field. The brain write is kept as a best-effort copy for readers that
// look there, but a refused brain write no longer decides whether the layer counted. Asking for
// a layer before its predecessors exist is still refused by name.
import { NextResponse } from "next/server";
import { aiBinding } from "../../../lib/ai/binding";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { isQuotaError } from "../../../lib/ai/limits";
import { brainForModel } from "../../../lib/brand-brain/for-model";
import { LAYERS, buildLayerPrompt, missingPrerequisites, type LayerKey } from "../../../lib/layers/pipeline";

export const dynamic = "force-dynamic";

/**
 * The newest row per layer is that layer's current output: a layer can be re-run, and the chain
 * should read the latest thinking, not the first attempt. It is a pure index, and it lives outside
 * the handler so the handler reads as what it does: read, ask the model, write.
 */
function latestPerLayer(rows: Array<{ layer: LayerKey; body: string; created_at: string }>): Map<LayerKey, { text: string; at: string }> {
  const latest = new Map<LayerKey, { text: string; at: string }>();
  for (const row of rows) {
    if (!latest.has(row.layer) && String(row.body ?? "").trim()) latest.set(row.layer, { text: row.body, at: row.created_at });
  }
  return latest;
}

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

  const project = await sb.from("projects").select("id,product_name,workspace_id,organization_id").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) return NextResponse.json({ ok: false, code: "project_read_failed", message: project.error.message }, { status: 400 });
  if (!project.data) return NextResponse.json({ ok: false, code: "project_not_found" }, { status: 404 });

  const [brainRead, layerRead] = await Promise.all([
    sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", projectId).is("deleted_at", null),
    sb.from("layer_runs").select("layer,body,created_at").eq("project_id", projectId).order("created_at", { ascending: false }).limit(60),
  ]);
  if (brainRead.error) return NextResponse.json({ ok: false, code: "brain_read_failed", message: brainRead.error.message }, { status: 400 });
  if (layerRead.error) return NextResponse.json({ ok: false, code: "layers_read_failed", message: layerRead.error.message }, { status: 400 });

  const latest = latestPerLayer((layerRead.data ?? []) as Array<{ layer: LayerKey; body: string; created_at: string }>);
  const done = Array.from(latest.keys());
  const missing = missingPrerequisites(layer, done);
  if (missing.length) {
    return NextResponse.json({ ok: false, code: "missing_prerequisites", missing, message: `الطبقة دي بتقرا اللي قبلها — ناقص: ${missing.join(" · ")}` }, { status: 409 });
  }

  // The same shape every other channel gets: the layer reads the brand the way the copy and the
  // landing page read it, so one brand cannot come out in two tones.
  let brainModel;
  try {
    brainModel = await brainForModel(sb, projectId);
  } catch (err) {
    return NextResponse.json({ ok: false, code: "brain_read_failed", message: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
  const brain = brainModel.sections.flatMap((section) => section.fields);
  // Only the layers before this one are evidence. A layer that reads the layer after it would be
  // reading a conclusion it has not reached yet.
  const position = LAYERS.findIndex((l) => l.key === layer);
  const evidence = LAYERS.slice(0, position)
    .filter((l) => latest.has(l.key))
    .map((l) => ({ layer: l.key, text: latest.get(l.key)!.text }));

  let cfAi: CloudflareAiBinding | undefined;
  // The binding is on the request's Cloudflare context, never on a global the worker does not set.
  cfAi = (await aiBinding()) ?? undefined;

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

  const stored = await sb.from("layer_runs").insert({
    workspace_id: (project.data as { workspace_id: string }).workspace_id,
    organization_id: (project.data as { organization_id: string }).organization_id,
    project_id: projectId,
    layer,
    body: text.slice(0, 12000),
    read_layers: evidence.length,
    evidence_count: brain.length,
    model: provider.key,
  });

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
  if (stored.error) {
    // A generated output that cannot be stored is not a delivered layer: it is reported as a
    // failure that carries the text, so nobody reads it as saved.
    return NextResponse.json({
      ok: false,
      code: "store_failed",
      message: `المخرج اتولّد بس ماتخزنش في layer_runs: ${stored.error.message}`,
      layer,
      text: text.slice(0, 6000),
    }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    layer,
    text: text.slice(0, 6000),
    read_layers: evidence.length,
    evidence: brain.length,
    model: provider.key,
    stored: true,
    brain_copy: !writeError,
    warning: writeError ? `النسخة في البرين ماتكتبتش (الطبقة متخزنة في layer_runs): ${writeError.message}` : undefined,
  });
}
