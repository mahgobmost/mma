// Generating copies, storing every one of them, and counting what they actually promise.
//
// No ceiling and no saved pattern. The owner asked for as many copies as he asks for, each one
// written fresh: every batch gets its own angles, segments and hook types, a copy that repeats
// one already written is dropped, and the answer says how many were asked for, written, dropped
// and stored. A request larger than one call can finish comes back with what is left to do.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { isQuotaError } from "../../../lib/ai/limits";
import { ALLOWED_NUMBERS, consistency, guardCopy, type Copy } from "../../../lib/copy/guard";
import { isDuplicate } from "../../../lib/copy/variety";
import { pickFor, platformRules } from "../../../lib/skills/copy";
import { clicheShare, conceptFor, judgeIdea, styleDiversity, type Idea } from "../../../lib/copy/concept";

export const dynamic = "force-dynamic";

const BATCH = 10;
/** The call keeps writing until it hits this wall clock, then reports what is left. */
const TIME_BUDGET_MS = 22000;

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

function parseIdeas(text: string): Idea[] {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return [];
  try {
    const raw = JSON.parse(text.slice(start, end + 1)) as Array<Record<string, unknown>>;
    return raw
      .map((r) => ({
        concept: String(r.concept ?? "").trim(),
        line: String(r.line ?? "").trim(),
        whyFits: String(r.whyFits ?? "").trim(),
        breaksObjection: String(r.breaksObjection ?? "").trim(),
        expected: String(r.expected ?? "").trim(),
      }))
      .filter((i) => i.line);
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
  const requested = Math.max(1, Math.floor(Number(body.count ?? 10)));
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

  /** One model call, trimmed: the idea pass and the copy pass both go through here. */
  const call = async (systemText: string, promptText: string, maxTokens: number): Promise<string> => {
    const result = await provider.generate({ system: systemText, prompt: promptText, maxTokens });
    return result.text.trim();
  };

  const ideaSystem = [
    "أنت استراتيجي أفكار إعلانية. بتفكر قبل ما تكتب.",
    "الفكرة لازم تكون محددة، ومختلفة عن أي فكرة تانية في الدفعة، ومناسبة للشريحة والمرحلة.",
    "ممنوع فكرة عامة زي «السعر أحسن» — لازم مشهد أو اعتراض أو مقارنة محددة.",
  ].join("\n");

  const system = [
    "انت كوبي رايتر مصري شاطر. بتكتب إعلانات بالعامية المصرية، من غير فصحى.",
    "الشحن مجاني للعميل — تقدر تقولها. الكوبون المسموح SAVE10 بس (خصم ٥٠ جنيه).",
    "ممنوع أي نسبة خصم (٥٠٪ وأمثالها) · ممنوع كوبون غير SAVE10 · ممنوع أي رقم بره الأرقام المسموحة.",
    `الأرقام المسموحة بس: ${ALLOWED_NUMBERS.filter((n) => /^[0-9]/.test(n)).join(" · ")}.`,
    `الوعد الأساسي لازم يكون نفس الجملة دي بالحرف في core_promise: «${corePromise}»`,
    "كل كوبي: {\"hook\":\"...\",\"body\":\"...\",\"cta\":\"...\",\"core_promise\":\"...\"}.",
    "الرد JSON بس: {\"copies\":[...]}",
  ].join("\n");

  // What is already written, so a new batch does not repeat it.
  const existingRead = await sb.from("copy_drafts").select("hook,body").eq("project_id", projectId).limit(2000);
  if (existingRead.error) return NextResponse.json({ ok: false, code: "existing_read_failed", message: existingRead.error.message }, { status: 400 });
  const existing: Copy[] = ((existingRead.data ?? []) as Array<{ hook: string; body: string }>).map((r) => ({ hook: r.hook, body: r.body, cta: "" }));

  const all: Array<Copy & { violations: string[] }> = [];
  /** Which corner of the corpus each stored copy was written from, in the same order as `all`. */
  const provenance: Array<{ framework: string; angle: string; hook_type: string }> = [];
  const warnings: string[] = [];
  let batches = 0;
  let dropped = 0;
  let rejected = 0;
  let ideasRejected = 0;
  let failed = 0;
  let planned = 0;

  const startedAt = Date.now();
  // The loop stops on the number asked for or on the clock, never on an arbitrary batch count:
  // duplicates and rejected copies should not make a batch come back short for no reason.
  while (all.length < requested && Date.now() - startedAt < TIME_BUDGET_MS) {
    const want = Math.min(BATCH, requested - all.length);
    // Each copy is written from a corner of the corpus: framework, hook, angle, segment, objection.
    const picks = Array.from({ length: want }, (_, i) => pickFor(existing.length + planned + i));
    planned += want;
    batches += 1;

    // The idea comes first, and a weak idea is dropped before a line of copy is written.
    const ideaPrompt = [
      `المنتج: ${row.product_name ?? ""}`,
      `القناة: ${channel}`,
      "",
      "لكل واحدة من الأفكار دي اكتب فكرة في سطر واحد + ليه تنفع للشريحة دي + أنهي اعتراض بتقفله + إيه المتوقع يحصل:",
      ...picks.map((p, i) => `${i + 1}. الكونسبت: ${conceptFor(p.segment.key, undefined, i).title} · الشريحة: ${p.segment.title}`),
      "",
      "رجّع JSON array بس: [{\"concept\":\"\",\"line\":\"\",\"whyFits\":\"\",\"breaksObjection\":\"\",\"expected\":\"\"}]",
    ].join("\n");

    let ideas: Idea[] = [];
    try {
      ideas = parseIdeas(await call(ideaSystem, ideaPrompt, 900));
    } catch {
      ideas = [];
    }
    const keptIdeas: Idea[] = [];
    for (const idea of ideas) {
      const verdict = judgeIdea(idea, keptIdeas);
      if (verdict.ok) keptIdeas.push(idea);
      else ideasRejected += 1;
    }
    if (!keptIdeas.length) {
      failed += want;
      warnings.push(`batch ${batches}: مفيش فكرة عدّت الحكم`);
      continue;
    }

    const prompt = [
      `المنتج: ${row.product_name ?? ""}`,
      `القناة: ${channel}`,
      "",
      "أدلة البرين:",
      brain.map((b) => `- ${b.field}: ${b.value.slice(0, 200)}`).join("\n").slice(0, 5000),
      "",
      "اكتب كوبي واحدة لكل سطر من الخطة دي، بنفس الترتيب، وكل واحدة بهوك وبودي وCTA:",
      ...keptIdeas.map((idea, i) => `${i + 1}. الفكرة: ${idea.line} · الكونسبت: ${idea.concept} · ليه تنفع: ${idea.whyFits} · بتقفل: ${idea.breaksObjection} · المتوقع: ${idea.expected}`),
      platformRules(channel).length ? `قواعد البلاتفورم (${channel}): ${platformRules(channel).join(" · ")}` : "",
      "",
      "ممنوع تكرار فكرة أو جملة من أي كوبي تانية. كل واحدة لازم تكون فكرة مستقلة.",
    ].join("\n");

    let text = "";
    try {
      const result = await provider.generate({ system, prompt, maxTokens: 2200 });
      text = result.text;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 400 });
      if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_exhausted", message, generated: all.length, stored: all.length }, { status: 409 });
      failed += want;
      warnings.push(`batch ${batches}: ${message.slice(0, 100)}`);
      continue;
    }

    const parsed = parseCopies(text);
    if (parsed.length === 0) {
      failed += want;
      warnings.push(`batch ${batches}: الرد مش JSON صالح أو مفيهوش copies`);
      continue;
    }

    const accepted: Array<Copy & { violations: string[] }> = [];
    const acceptedProvenance: Array<{ framework: string; angle: string; hook_type: string }> = [];
    for (const [n, copy] of parsed.entries()) {
      if (all.length + accepted.length >= requested) break;
      const pick = picks[n] ?? picks[picks.length - 1]!;
      const guarded = guardCopy(copy);
      if (isDuplicate(guarded, [...existing, ...all, ...accepted])) {
        dropped += 1;
        continue;
      }
      if (guarded.violations.length) {
        rejected += 1;
        continue;
      }
      accepted.push(guarded);
      acceptedProvenance.push({ framework: pick.framework.key, angle: pick.angle.key, hook_type: pick.hook.key });
    }

    // Stored as soon as they exist: a batch that dies on the next call must not lose this one.
    if (accepted.length) {
      const written = await sb.from("copy_drafts").insert(
        accepted.map((copy, i) => ({
          workspace_id: row.workspace_id,
          organization_id: row.organization_id,
          project_id: projectId,
          batch: batches,
          channel,
          hook: copy.hook.slice(0, 400),
          body: copy.body.slice(0, 2000),
          cta: copy.cta.slice(0, 200),
          core_promise: copy.core_promise ?? null,
          violations: copy.violations,
          framework: acceptedProvenance[i]?.framework ?? null,
          angle: acceptedProvenance[i]?.angle ?? null,
          hook_type: acceptedProvenance[i]?.hook_type ?? null,
        })),
      );
      if (written.error) {
        failed += accepted.length;
        warnings.push(`store_failed_batch_${batches}: ${written.error.message}`);
      } else {
        all.push(...accepted);
        provenance.push(...acceptedProvenance);
      }
    }
  }

  if (all.length === 0) {
    return NextResponse.json({ ok: false, code: "no_copies", message: warnings.join(" · ") || "مفيش كوبي اتولّد.", warnings }, { status: 502 });
  }

  const stats = consistency(all, corePromise);
  const diversity = styleDiversity(all);
  const cliches = clicheShare(all);
  const violationCounts: Record<string, number> = {};
  for (const copy of all) for (const v of copy.violations) {
    const key = v.split(":")[0]!.trim();
    violationCounts[key] = (violationCounts[key] ?? 0) + 1;
  }

  const storedTotal = await sb.from("copy_drafts").select("id", { count: "exact", head: true }).eq("project_id", projectId);

  return NextResponse.json({
    ok: true,
    requested,
    generated: all.length,
    failed,
    duplicates_dropped: dropped,
    regenerated_clean: rejected,
    ideas_rejected: ideasRejected,
    style_diversity: diversity,
    cliche_share: cliches.slice(0, 3),
    stored: all.length,
    total_stored: storedTotal.count ?? null,
    remaining: Math.max(0, requested - all.length),
    batches,
    core_promise: corePromise,
    consistency: stats,
    violations: violationCounts,
    warnings,
    samples: all.slice(0, 5),
    model: provider.key,
  });
}
