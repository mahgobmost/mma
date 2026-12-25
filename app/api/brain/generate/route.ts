// Generating the brain's missing fields with the model, from the evidence already recorded.
//
// The default path is the AI, not the owner: this route fills every input field it can and
// records each one as an inference with its confidence and the evidence it used. A field the
// model will not stand behind comes back empty with the reason, and nothing is ever asked of
// the person in order for the chain to run.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../../lib/ai/provider";
import { isQuotaError } from "../../../../lib/ai/limits";
import { buildGenerationPrompt, parseGeneration, tagFor, type BrainValue, type FieldDef } from "../../../../lib/brain/generate";

export const dynamic = "force-dynamic";

const OUTPUT_SECTIONS = "(campaigns,content,copy,creative,learning,lifecycle,media,qa)";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let body: { projectId?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const projectId = String(body.projectId ?? "").trim();
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const project = await sb.from("projects").select("id,workspace_id,organization_id,product_name").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) return NextResponse.json({ ok: false, code: "project_read_failed", message: project.error.message }, { status: 400 });
  if (!project.data) return NextResponse.json({ ok: false, code: "project_not_found" }, { status: 404 });
  const projectRow = project.data as { workspace_id: string; organization_id: string; product_name: string | null };

  const [defsRead, valuesRead] = await Promise.all([
    sb.from("brand_brain_field_defs").select("section_key,field_key,missing_question").not("section_key", "in", OUTPUT_SECTIONS),
    sb.from("brand_brain_fields").select("section_key,field_key,value,tag,source").eq("project_id", projectId).is("deleted_at", null),
  ]);
  if (defsRead.error) return NextResponse.json({ ok: false, code: "defs_read_failed", message: defsRead.error.message }, { status: 400 });
  if (valuesRead.error) return NextResponse.json({ ok: false, code: "brain_read_failed", message: valuesRead.error.message }, { status: 400 });

  const brain: BrainValue[] = ((valuesRead.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown; tag: string; source: string | null }>).map((row) => ({
    field: `${row.section_key}.${row.field_key}`,
    value: typeof row.value === "string" ? row.value : row.value === null ? "" : JSON.stringify(row.value),
    tag: row.tag,
    source: row.source,
  }));
  const filled = new Set(brain.filter((b) => b.value.trim()).map((b) => b.field));
  const missing = ((defsRead.data ?? []) as FieldDef[]).filter((d) => !filled.has(`${d.section_key}.${d.field_key}`));
  if (missing.length === 0) return NextResponse.json({ ok: true, generated: 0, message: "مفيش حقل مدخلات ناقص." });

  let cfAi: CloudflareAiBinding | undefined;
  try {
    const ctx = (globalThis as unknown as { __env__?: { AI?: CloudflareAiBinding } }).__env__;
    if (ctx?.AI && typeof ctx.AI.run === "function") cfAi = ctx.AI;
  } catch {
    cfAi = undefined;
  }

  const provider = createProvider(process.env, cfAi);

  // One call for 48 fields truncates the answer and the JSON never closes. The fields are
  // generated in small batches, so a batch that fails costs that batch and not the whole run.
  const BATCH = 8;
  let written = 0;
  const fields: Array<{ field: string; confidence: number; tag: string; basis: string }> = [];
  const warnings: string[] = [];

  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH);
    const { system, prompt } = buildGenerationPrompt(batch, brain, String(projectRow.product_name ?? ""));
    let text = "";
    try {
      const result = await provider.generate({ system, prompt, maxTokens: 1200 });
      text = result.text;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 400 });
      if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_exhausted", message }, { status: 409 });
      warnings.push(`batch ${i / BATCH + 1}: ${message.slice(0, 120)}`);
      continue;
    }

    const parsed = parseGeneration(text, batch);
    if (parsed.error) warnings.push(`batch ${i / BATCH + 1}: ${parsed.error}`);
    for (const item of parsed.fields) {
      const [section, ...rest] = item.field.split(".");
      const { error } = await sb.rpc("bb_write", {
        p_project: projectId,
        p_section: section,
        p_field: rest.join("."),
        p_item: "default",
        p_value: item.value,
        p_tag: tagFor(item.confidence),
        p_source: `توليد بالموديل (${provider.key}) من أدلة البرين`,
        p_confidence: item.confidence >= 50 ? "medium" : "low",
        p_reason: `ثقة ${item.confidence}% — الأساس: ${item.basis}`.slice(0, 500),
        p_author: "ai",
      });
      if (!error) {
        written += 1;
        fields.push({ field: item.field, confidence: item.confidence, tag: tagFor(item.confidence), basis: item.basis.slice(0, 160) });
      }
    }
  }

  return NextResponse.json({
    ok: true,
    generated: written,
    asked: missing.length,
    skipped: missing.length - fields.length,
    warning: warnings.length ? warnings.join(" · ") : undefined,
    model: provider.key,
    fields,
  });
}
