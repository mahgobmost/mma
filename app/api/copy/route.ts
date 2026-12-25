// Generating copies, storing every one of them, and counting what they actually promise.
//
// The owner asked for a hundred full copies (hook, body, CTA) with real consistency checking.
// So each batch is generated, every copy is guarded against the three rules that have already
// burned this project, and every copy is stored — a copy that is not stored is a copy lost.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { isQuotaError } from "../../../lib/ai/limits";
import { ALLOWED_NUMBERS, consistency, guardCopy, type Copy } from "../../../lib/copy/guard";

export const dynamic = "force-dynamic";

const BATCH = 10;

function parseCopies(text: string): Copy[] {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return [];
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as { copies?: unknown };
    if (!Array.isArray(parsed.copies)) return [];
    return parsed.copies
      .map((raw) => {
        const c = raw as { hook?: unknown; body?: unknown; cta?: unknown; core_promise?: unknown };
        return {
          hook: String(c.hook ?? "").trim(),
          body: String(c.body ?? "").trim(),
          cta: String(c.cta ?? "").trim(),
          core_promise: String(c.core_promise ?? "").trim(),
        };
      })
      .filter((c) => c.hook && c.body && c.cta);
  } catch {
    return [];
  }
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let body: { projectId?: string; count?: number; channel?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const projectId = String(body.projectId ?? "").trim();
  const count = Math.max(1, Math.min(100, Number(body.count ?? 10)));
  const channel = String(body.channel ?? "generic").trim() || "generic";
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project" }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const project = await sb.from("projects").select("id,workspace_id,organization_id,product_name").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) return NextResponse.json({ ok: false, code: "project_read_failed", message: project.error.message }, { status: 400 });
  if (!project.data) return NextResponse.json({ ok: false, code: "project_not_found" }, { status: 404 });
  const row = project.data as { workspace_id: string; organization_id: string; product_name: string | null };

  const brainRead = await sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", projectId).is("deleted_at", null);
  if (brainRead.error) return NextResponse.json({ ok: false, code: "brain_read_failed", message: brainRead.error.message }, { status: 400 });
  const brain = ((brainRead.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown }>)
    .map((r) => ({ field: `${r.section_key}.${r.field_key}`, value: typeof r.value === "string" ? r.value : JSON.stringify(r.value ?? "") }))
    .filter((r) => r.value.trim() && r.value !== "null");

  const promiseRow = brain.find((b) => b.field === "messaging.core_message") ?? brain.find((b) => b.field === "offers.offers");
  const corePromise = String(promiseRow?.value ?? "").trim();
  if (!corePromise) {
    return NextResponse.json({ ok: false, code: "no_promise", message: "مفيش وعد أساسي في البرين — الكوبي من غيره هيبقى كلام." }, { status: 409 });
  }

  let cfAi: CloudflareAiBinding | undefined;
  try {
    const ctx = (globalThis as unknown as { __env__?: { AI?: CloudflareAiBinding } }).__env__;
    if (ctx?.AI && typeof ctx.AI.run === "function") cfAi = ctx.AI;
  } catch {
    cfAi = undefined;
  }
  const provider = createProvider(process.env, cfAi);

  const system = [
    "انت كوبي رايتر مصري شاطر. بتكتب إعلانات بالعامية المصرية، من غير فصحى.",
    "قواعد ممنوعة منعًا باتًا: ممنوع تقول شحن مجاني · ممنوع تذكر كوبون أو كود خصم · ممنوع أي رقم غير الأرقام المسموحة.",
    `الأرقام المسموحة بس: ${ALLOWED_NUMBERS.filter((n) => /^[0-9]/.test(n)).join(" · ")}.`,
    `الوعد الأساسي لازم يكون نفس الجملة دي بالحرف في core_promise: «${corePromise}»`,
    "كل كوبي: {\"hook\":\"...\",\"body\":\"...\",\"cta\":\"...\",\"core_promise\":\"...\"}.",
    "الرد JSON بس: {\"copies\":[...]}",
  ].join("\n");

  const all: Array<Copy & { violations: string[] }> = [];
  const warnings: string[] = [];
  let batches = 0;

  for (let done = 0; done < count; done += BATCH) {
    const want = Math.min(BATCH, count - done);
    const prompt = [
      `المنتج: ${row.product_name ?? ""}`,
      `القناة: ${channel}`,
      "",
      "أدلة البرين:",
      brain.map((b) => `- ${b.field}: ${b.value.slice(0, 200)}`).join("\n").slice(0, 6000),
      "",
      `اكتب ${want} كوبي كاملة ومختلفة عن بعضها في الأنجل، وكل واحدة هوك + بودي + CTA.`,
    ].join("\n");

    let text = "";
    try {
      const result = await provider.generate({ system, prompt, maxTokens: 2200 });
      text = result.text;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 400 });
      if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_exhausted", message }, { status: 409 });
      warnings.push(`batch ${batches + 1}: ${message.slice(0, 100)}`);
      continue;
    }

    const parsed = parseCopies(text);
    batches += 1;
    if (parsed.length === 0) {
      warnings.push(`batch ${batches}: الرد مش JSON صالح أو مفيهوش copies`);
      continue;
    }
    for (const copy of parsed) all.push(guardCopy(copy));
  }

  if (all.length === 0) {
    return NextResponse.json({ ok: false, code: "no_copies", message: warnings.join(" · ") || "مفيش كوبي اتولّد.", warnings }, { status: 502 });
  }

  const inserted = await sb.from("copy_drafts").insert(
    all.map((copy, index) => ({
      workspace_id: row.workspace_id,
      organization_id: row.organization_id,
      project_id: projectId,
      batch: Math.floor(index / BATCH) + 1,
      channel,
      hook: copy.hook.slice(0, 400),
      body: copy.body.slice(0, 2000),
      cta: copy.cta.slice(0, 200),
      core_promise: copy.core_promise ?? null,
      violations: copy.violations,
    })),
  );
  if (inserted.error) {
    return NextResponse.json({ ok: false, code: "store_failed", message: inserted.error.message, generated: all.length }, { status: 400 });
  }

  const stats = consistency(all, corePromise);
  const violationCounts: Record<string, number> = {};
  for (const copy of all) for (const v of copy.violations) {
    const key = v.split(":")[0]!.trim();
    violationCounts[key] = (violationCounts[key] ?? 0) + 1;
  }

  return NextResponse.json({
    ok: true,
    generated: all.length,
    stored: all.length,
    batches,
    core_promise: corePromise,
    consistency: stats,
    violations: violationCounts,
    warnings,
    samples: all.slice(0, 5),
    model: provider.key,
  });
}
