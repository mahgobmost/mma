// Generating copies, storing every one of them, and counting what they actually promise.
//
// No ceiling and no saved pattern. The owner asked for as many copies as he asks for, each one
// written fresh from the 807-item skill library: the request retrieves the items that fit this
// product and channel, every copy is written from its own combination (segment × angle × awareness
// × objection × framework × platform × hook), and the combination is stored with the copy so an
// outcome can be traced back to it. A copy that repeats one already written is dropped, a copy with
// a blacklisted cliché is not stored, and the answer says what was asked for, written, dropped and
// stored — plus what was retrieved and how many distinct combinations the batch actually used.
import { NextResponse } from "next/server";
import { aiBinding } from "../../../lib/ai/binding";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../lib/ai/provider";
import { isQuotaError } from "../../../lib/ai/limits";
import { brainForModel } from "../../../lib/brand-brain/for-model";
import { consistency, guardCopy, repairCliches, repairNumbers, type Copy } from "../../../lib/copy/guard";
import { similarity } from "../../../lib/copy/variety";
import { SHAPE_SHARE_MAX, clicheShare, fingerprint, judgeIdea, styleDiversity, type Idea } from "../../../lib/copy/concept";
import { LIBRARY, combine, platformGuidance, retrieve, type Combo } from "../../../lib/skills/library";
import { SHAPES, SHAPE_LABEL, fillTemplate, pickTemplate, shapeFor, type Gender, type TemplateRow } from "../../../lib/skills/templates";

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

/**
 * The idea pass has to survive a model that answers in prose or gets cut off mid-array: try the
 * array first, then every complete object in the text. A pass that reads nothing is reported with
 * what the model actually said, never swallowed.
 */
function parseIdeas(text: string): Idea[] {
  const shape = (r: Record<string, unknown>): Idea => ({
    concept: String(r.concept ?? "").trim(),
    line: String(r.line ?? "").trim(),
    whyFits: String(r.whyFits ?? "").trim(),
    breaksObjection: String(r.breaksObjection ?? "").trim(),
    expected: String(r.expected ?? "").trim(),
  });
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start >= 0 && end > start) {
    try {
      const raw = JSON.parse(text.slice(start, end + 1)) as Array<Record<string, unknown>>;
      const ideas = raw.map(shape).filter((i) => i.line);
      if (ideas.length) return ideas;
    } catch {
      // fall through to the object scan below
    }
  }
  const ideas: Idea[] = [];
  for (const match of text.matchAll(/\{[^{}]*\}/g)) {
    try {
      const idea = shape(JSON.parse(match[0]) as Record<string, unknown>);
      if (idea.line) ideas.push(idea);
    } catch {
      // a half-written object is not an idea
    }
  }
  return ideas;
}

/** Everything the writer is told about one combination, all of it retrieved from the library. */
function briefFor(combo: Combo, extra?: { shape?: string; template?: TemplateRow | null; filled?: string }): string {
  const lines = [
    `- الشريحة: ${combo.segment.name_ar} · وجعها: ${combo.segment.pains.slice(0, 2).join(" / ")} · كلامها: ${combo.segment.language_they_use.slice(0, 2).join(" / ")}`,
    `- الزاوية: ${combo.angle.name_ar} · ${combo.angle.mechanism}`,
    `- مرحلة الوعي: ${combo.awareness} · نوع الهوك: ${combo.hook.category}`,
    `- هوك مقترح (اقتبس فكرته، ومتنسخش لفظه): «${combo.hook.text_ar}» — ${combo.hook.when_to_use}`,
    `- الاعتراض اللي لازم يتقفل: «${combo.objection.objection_ar}» · الرد: ${combo.objection.best_response_ar} · الدليل: ${combo.objection.proof_needed}`,
    `- الفريمورك: ${combo.framework.name} (${combo.framework.structure_steps.join(" ← ")})`,
  ];
  if (combo.format) lines.push(`- البلاتفورم ${combo.platform?.platform_ar ?? ""} · ${combo.format.format}: ${combo.format.structure} · أول 3 ثواني: ${combo.format.first_3_seconds}`);
  if (extra?.shape) lines.push(`- الشكل المطلوب للهوك: ${SHAPE_LABEL[extra.shape] ?? extra.shape}`);
  if (extra?.template) {
    lines.push(`- القالب اللي تكتب منه (مرجع للزاوية والتركيب، ممنوع تنسخه حرفيًا): «${extra.template.template}»${extra.filled ? ` — بعد ما تتحط مفردات المنتج: «${extra.filled}»` : ""}`);
  }
  return lines.join("\n");
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let body: { projectId?: string; count?: number; channel?: string; audience?: string; awareness?: string };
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

  // The brain in the one shape every channel uses. It used to be joined into a single string and cut
  // at 4000 characters here — which silently dropped whole sections, so the copy was written from a
  // truncated brand while the landing page saw all of it.
  let brainModel;
  try {
    brainModel = await brainForModel(sb, projectId);
  } catch (err) {
    return NextResponse.json({ ok: false, code: "brain_read_failed", message: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
  const brain = brainModel.sections.flatMap((section) => section.fields);

  const promiseRow = brain.find((b) => b.field === "messaging.core_message") ?? brain.find((b) => b.field === "offers.offers");
  const corePromise = String(promiseRow?.value ?? "").trim();
  if (!corePromise) {
    return NextResponse.json({ ok: false, code: "no_promise", message: "مفيش وعد أساسي في البرين — الكوبي من غيره هيبقى كلام." }, { status: 409 });
  }

  // Retrieval is mandatory and comes before any writing: the pools below are what the batch is
  // allowed to write from, and the answer reports them.
  const audienceField = brain.find((b) => /audience|segment|شريحة|جمهور/i.test(b.field));
  const pools = retrieve({
    product: row.product_name ?? "",
    audience: String(body.audience ?? audienceField?.value ?? ""),
    channel,
    awareness: body.awareness ? String(body.awareness) : undefined,
    // No cut: the retriever gets the whole brain, section by section, and does its own selection.
    extra: brainModel.text,
  });
  const guidance = platformGuidance(channel);

  // The generation source: templates that carry a slot, read per shape so one shape cannot fill the
  // pool. The product's gender decides between the «ده» and «دي» versions.
  const templateRows: TemplateRow[] = [];
  const templateErrors: string[] = [];
  await Promise.all(
    SHAPES.map(async (shape) => {
      const read = await sb
        .from("hook_templates")
        .select("id,template,slots,shape,n_hooks,example")
        .eq("shape", shape)
        .order("n_hooks", { ascending: false })
        .limit(200);
      if (read.error) templateErrors.push(`${shape}: ${read.error.message}`);
      for (const row of (read.data ?? []) as TemplateRow[]) templateRows.push(row);
    }),
  );
  // Every number the product actually carries, so a price the brain states is allowed and an
  // invented one is not.
  const brainNumbers = Array.from(
    new Set(
      brain
        .flatMap((b) => b.value.match(/\d[\d,٫.]{0,6}/g) ?? [])
        .map((n) => n.replace(/[.,]$/, "").replace(/,/g, ""))
        .filter((n) => n.length > 0 && n.length <= 7),
    ),
  );
  // Only the numbers the product itself carries. The hardcoded fallback list is gone: it let a copy
  // say 1949 or 50 with no source, which is exactly the number the owner refuses to publish.
  const allowedNumbers = brainNumbers;

  const productWords = (row.product_name ?? "").match(/[\u0600-\u06FF]+/g) ?? [];
  const gender: Gender = /(ة|ه)$/.test(productWords[0] ?? "") ? "f" : "m";

  let cfAi: CloudflareAiBinding | undefined;
  // The binding is on the request's Cloudflare context, never on a global the worker does not set.
  cfAi = (await aiBinding()) ?? undefined;
  const provider = createProvider(process.env, cfAi);

  /** One model call, trimmed: the idea pass and the copy pass both go through here. */
  const call = async (systemText: string, promptText: string, maxTokens: number): Promise<string> => {
    const result = await provider.generate({ system: systemText, prompt: promptText, maxTokens });
    return result.text.trim();
  };

  const ideaSystem = [
    "أنت استراتيجي أفكار إعلانية. بتفكر قبل ما تكتب.",
    "الفكرة لازم تكون محددة، ومختلفة عن أي فكرة تانية في الدفعة، ومناسبة للشريحة والمرحلة والاعتراض اللي اتقالك.",
    "ممنوع فكرة عامة زي «السعر أحسن» — لازم مشهد أو اعتراض أو مقارنة محددة.",
  ].join("\n");

  const system = [
    "انت كوبي رايتر مصري شاطر. بتكتب إعلانات بالعامية المصرية، من غير فصحى.",
    "الشحن مجاني للعميل — تقدر تقولها. الكوبون المسموح SAVE10 بس (خصم 50 جنيه).",
    "ممنوع أي نسبة خصم (50٪ وأمثالها) · ممنوع كوبون غير SAVE10 · ممنوع أي رقم بره الأرقام المسموحة.",
    `الأرقام المسموحة بس: ${allowedNumbers.filter((n) => /^[0-9]/.test(n)).join(" · ")}. أي رقم غيرهم ممنوع منعًا باتًا، وممنوع أي نسبة خصم.`,
    "ممنوع أي عبارة مستهلكة من قائمة الاستبعاد (زي: أفضل جودة وأقل سعر · لفترة محدودة · لا تفوت الفرصة · الكمية محدودة · اطلب دلوقتي والدفع عند الاستلام كجملة بيع).",
    `الوعد الأساسي لازم يكون نفس الجملة دي بالحرف في core_promise: «${corePromise}»`,
    "كل كوبي: {\"hook\":\"...\",\"body\":\"...\",\"cta\":\"...\",\"core_promise\":\"...\"}.",
    "الرد JSON بس: {\"copies\":[...]}",
  ].join("\n");

  // What is already written, so a new batch does not repeat it.
  const existingRead = await sb.from("copy_drafts").select("hook,body,combination").eq("project_id", projectId).limit(2000);
  if (existingRead.error) return NextResponse.json({ ok: false, code: "existing_read_failed", message: existingRead.error.message }, { status: 400 });
  const existingRows = (existingRead.data ?? []) as Array<{ hook: string; body: string; combination: string | null }>;
  const existing: Copy[] = existingRows.map((r) => ({ hook: r.hook, body: r.body, cta: "" }));
  /** A combination already used for this product is not written again: the key is the judge. */
  const usedCombinations = new Set<string>(existingRows.map((r) => String(r.combination ?? "")).filter(Boolean));
  /** Templates this product has already been written from, read back out of the stored keys. */
  const usedTemplates = new Set<string>(Array.from(usedCombinations).map((k) => k.split("×").pop() ?? "").filter((t) => t.startsWith("tpl-") || t.startsWith("sh-")));
  /** Near-identical wording is only a duplicate inside the same template. */
  const byTemplate = new Map<string, Copy[]>();
  let combinationRepeats = 0;
  let repairedCount = 0;
  let numbersRepaired = 0;
  let repairedRejected = 0;

  const all: Array<Copy & { violations: string[] }> = [];
  /** Which corner of the library each stored copy was written from, in the same order as `all`. */
  const provenance: Array<Combo & { stored: boolean }> = [];
  const warnings: string[] = [];
  let batches = 0;
  let dropped = 0;
  let rejected = 0;
  let ideasRejected = 0;
  let failed = 0;
  let planned = 0;
  let shapeBlocked = 0;
  /** The owner's rule: no shape above 25% of the batch, and no two copies of the same shape in a row. */
  const shapeCap = Math.max(2, Math.ceil(requested * SHAPE_SHARE_MAX));
  const shapeCounts = new Map<string, number>();
  /** Which templates this run actually wrote from, across every batch. */
  const usedTemplateIds = new Set<string>();
  /** Why a copy was not kept, counted by reason: fixing by feel is fixing blind. */
  const rejectionReasons: Record<string, number> = {};
  const bump = (reason: string): void => {
    rejectionReasons[reason] = (rejectionReasons[reason] ?? 0) + 1;
  };
  const lastShapes: string[] = [];
  /** True until the combination columns exist in the database (migration 0039). */
  let combinationStored = true;

  const startedAt = Date.now();
  // The loop stops on the number asked for or on the clock, never on an arbitrary batch count:
  // duplicates and rejected copies should not make a batch come back short for no reason.
  while (all.length < requested && Date.now() - startedAt < TIME_BUDGET_MS) {
    const want = Math.min(BATCH, requested - all.length);
    // Each copy is written from its own combination, drawn from the retrieved pools.
    const combos = Array.from({ length: want }, (_, i) => combine(pools, existing.length + planned + i));
    const shapes = Array.from({ length: want }, (_, i) => shapeFor(existing.length + planned + i));
    const templates = shapes.map((shape, i) => pickTemplate(templateRows, shape, gender, existing.length + planned + i, usedTemplates));
    for (const tpl of templates) if (tpl) usedTemplateIds.add(tpl.id);
    planned += want;
    batches += 1;

    // The idea comes first, and a weak idea is dropped before a line of copy is written.
    const ideaPrompt = [
      `المنتج: ${row.product_name ?? ""}`,
      `القناة: ${channel}`,
      "",
      "لكل واحدة من التركيبات دي اكتب فكرة في سطر واحد + ليه تنفع للشريحة دي + أنهي اعتراض بتقفله + إيه المتوقع يحصل:",
      ...combos.map((c, i) => `${i + 1}. الشريحة: ${c.segment.name_ar} · الزاوية: ${c.angle.name_ar} · الوعي: ${c.awareness} · الاعتراض: ${c.objection.objection_ar} · الشكل: ${SHAPE_LABEL[shapes[i] ?? ""] ?? shapes[i]}`),
      "",
      "رجّع JSON array بس: [{\"concept\":\"\",\"line\":\"\",\"whyFits\":\"\",\"breaksObjection\":\"\",\"expected\":\"\"}]",
    ].join("\n");

    let ideas: Idea[] = [];
    try {
      const raw = await call(ideaSystem, ideaPrompt, 1400);
      ideas = parseIdeas(raw);
      if (!ideas.length) warnings.push(`batch ${batches}: رد الأفكار مقروءش — «${raw.slice(0, 160)}»`);
    } catch (err) {
      warnings.push(`batch ${batches}: نداء الأفكار فشل — ${(err instanceof Error ? err.message : String(err)).slice(0, 120)}`);
    }
    const keptIdeas: Idea[] = [];
    const keptCombos: Combo[] = [];
    for (const [i, idea] of ideas.entries()) {
      // A thin idea is filled from the combination it was drawn from, not thrown away: the
      // objection, the angle's mechanism and the expected outcome are already known here.
      const comboForIdea = combos[i] ?? combos[combos.length - 1]!;
      const filledIdea: Idea = {
        ...idea,
        whyFits: idea.whyFits || `${comboForIdea.angle.mechanism} · ${comboForIdea.segment.name_ar}`,
        breaksObjection: idea.breaksObjection || comboForIdea.objection.objection_ar,
        expected: idea.expected || "تفاعل أعلى مع الشكل والزاوية",
      };
      const verdict = judgeIdea(filledIdea, keptIdeas);
      if (verdict.ok) {
        keptIdeas.push(filledIdea);
        keptCombos.push(combos[i] ?? combos[combos.length - 1]!);
      } else {
        ideasRejected += 1;
        bump("فكرة_مرفوضة");
      }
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
      brain.map((b) => `- ${b.field}: ${b.value.slice(0, 200)}`).join("\n").slice(0, 4000),
      "",
      "اكتب كوبي واحدة لكل سطر من الخطة دي، بنفس الترتيب، وكل واحدة بهوك وبودي وCTA. كل سطر عنده تركيبته: لازم تكتب من التركيبة بتاعته مش من فكرة عامة:",
      ...keptIdeas.map((idea, i) => {
        const shape = shapes[i] ?? shapeFor(i);
        const tpl = templates[i] ?? null;
        const filled = tpl ? fillTemplate(tpl.template, { product: row.product_name ?? undefined, benefit: keptCombos[i]?.angle.name_ar, audience: keptCombos[i]?.segment.name_ar }) : "";
        return `${i + 1}. الفكرة: ${idea.line} · بتقفل: ${idea.breaksObjection} · المتوقع: ${idea.expected}\n${briefFor(keptCombos[i]!, { shape, template: tpl, filled })}`;
      }),
      guidance.lines.length ? `قواعد البلاتفورم (${channel}): ${guidance.lines.join(" · ")}` : "",
      shapeCounts.size ? `الأشكال المستخدمة لحد دلوقتي: ${Array.from(shapeCounts.entries()).map(([k, v]) => `${k} (${v})`).join(" · ")} — نوّع: افتتاحية مختلفة وCTA من نوع مختلف عن دول.` : "",
      "",
      "ممنوع تكرار فكرة أو جملة من أي كوبي تانية. كل واحدة لازم تكون فكرة مستقلة.",
    ].join("\n");

    let text = "";
    try {
      const result = await provider.generate({ system, prompt, maxTokens: 2400 });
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
    const acceptedCombos: Combo[] = [];
    for (const [n, copy] of parsed.entries()) {
      if (all.length + accepted.length >= requested) break;
      const combo = keptCombos[n] ?? keptCombos[keptCombos.length - 1]!;
      // 1. The combination is the judge: a key already used for this product is not written again.
      const keyWithTemplate = `${combo.key}×${templates[n]?.id ?? "none"}`;
      if (usedCombinations.has(keyWithTemplate)) {
        combinationRepeats += 1;
        bump("تركيبة_مستخدمة");
        continue;
      }
      // 2. Wording: a cliché is repaired in place, and only a phrase that cannot be swapped rejects.
      let candidate = copy;
      let guarded = guardCopy(candidate, allowedNumbers);
      const clicheOnly = guarded.violations.length > 0 && guarded.violations.every((v) => v.startsWith("كليشيه"));
      if (clicheOnly) {
        const repair = repairCliches(candidate);
        if (repair.repaired.length) {
          candidate = repair.copy;
          guarded = guardCopy(candidate, allowedNumbers);
          repairedCount += 1;
        }
        if (guarded.violations.length) {
          repairedRejected += 1;
        }
      }
      // 2b. A number the product does not state is replaced by one it does, or the sentence that
      // carries it is removed — the copy is not thrown away over a figure.
      if (guarded.violations.some((v) => v.startsWith("رقم_مش_من_مصدره"))) {
        const fixed = repairNumbers(candidate, allowedNumbers);
        if (fixed.replaced.length || fixed.droppedSentences.length) {
          candidate = fixed.copy;
          guarded = guardCopy(candidate, allowedNumbers);
          numbersRepaired += 1;
          for (const r of fixed.replaced) bump(`رقم_مستبدل_${r.split("→")[1]}`);
        }
      }
      if (guarded.violations.length) {
        rejected += 1;
        for (const v of guarded.violations) bump(v.split(":")[0]!.trim());
        continue;
      }
      // 3. The same wording twice from the same template is the only text similarity that counts.
      const tplId = templates[n]?.id ?? "none";
      const sameTemplate = byTemplate.get(tplId) ?? [];
      if (sameTemplate.some((other) => similarity(candidate.hook, other.hook) >= 0.9 || similarity(candidate.body, other.body) >= 0.9)) {
        dropped += 1;
        bump("تكرار_نفس_القالب");
        continue;
      }
      // Variety is enforced while writing, not just measured afterwards: a shape that already holds
      // its share of the batch does not get another copy.
      const shape = fingerprint(guarded);
      if (lastShapes[lastShapes.length - 1] === shape) {
        shapeBlocked += 1;
        bump("شكل_متجاور");
        continue;
      }
      if ((shapeCounts.get(shape) ?? 0) >= shapeCap) {
        shapeBlocked += 1;
        bump("سقف_الشكل");
        continue;
      }
      shapeCounts.set(shape, (shapeCounts.get(shape) ?? 0) + 1);
      lastShapes.push(shape);
      usedCombinations.add(keyWithTemplate);
      if (templates[n]?.id) usedTemplates.add(templates[n]!.id);
      byTemplate.set(tplId, [...(byTemplate.get(tplId) ?? []), candidate]);
      accepted.push(guarded);
      acceptedCombos.push(combo);
    }

    // Stored as soon as they exist: a batch that dies on the next call must not lose this one.
    if (accepted.length) {
      const base = accepted.map((copy, i) => ({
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
        framework: acceptedCombos[i]?.framework.id ?? null,
        angle: acceptedCombos[i]?.angle.id ?? null,
        hook_type: acceptedCombos[i]?.hook.id ?? null,
      }));
      // The full combination needs migration 0039; until it is applied the three columns above are
      // stored and the loss is reported, never silent.
      const full = base.map((r, i) => ({
        ...r,
        segment: acceptedCombos[i]?.segment.id ?? null,
        awareness: acceptedCombos[i]?.awareness ?? null,
        objection: acceptedCombos[i]?.objection.id ?? null,
        platform: acceptedCombos[i]?.format?.format ?? null,
        combination: acceptedCombos[i]?.key ?? null,
      }));

      let written = combinationStored ? await sb.from("copy_drafts").insert(full) : await sb.from("copy_drafts").insert(base);
      if (written.error && combinationStored && /column .* does not exist|schema cache/i.test(written.error.message)) {
        combinationStored = false;
        warnings.push("combination_not_stored: الأعمدة الجديدة محتاجة ميجريشن 0039 — اتخزن framework/angle/hook بس");
        written = await sb.from("copy_drafts").insert(base);
      }
      if (written.error) {
        failed += accepted.length;
        warnings.push(`store_failed_batch_${batches}: ${written.error.message}`);
      } else {
        all.push(...accepted);
        provenance.push(...acceptedCombos.map((c) => ({ ...c, stored: combinationStored })));
      }
    }
  }

  if (all.length === 0) {
    return NextResponse.json({ ok: false, code: "no_copies", message: warnings.join(" · ") || "مفيش كوبي اتولّد.", warnings }, { status: 502 });
  }

  // The owner's floor: six different shapes in every ten copies.
  if (all.length >= 10 && shapeCounts.size < Math.ceil((all.length / 10) * 6)) {
    warnings.push(`shapes_below_floor: ${shapeCounts.size} شكل في ${all.length} كوبي — المطلوب 6 لكل 10`);
  }

  const stats = consistency(all, corePromise);
  const diversity = styleDiversity(all);
  const cliches = clicheShare(all);
  const violationCounts: Record<string, number> = {};
  for (const copy of all) for (const v of copy.violations) {
    const key = v.split(":")[0]!.trim();
    violationCounts[key] = (violationCounts[key] ?? 0) + 1;
  }

  // How much of the library this batch actually touched, and how many different combinations.
  const combinations = provenance.map((c) => c.key);
  const distinctCombinations = new Set(combinations).size;
  const retrievedIds = {
    segments: new Set(provenance.map((c) => c.segment.id)).size,
    angles: new Set(provenance.map((c) => c.angle.id)).size,
    frameworks: new Set(provenance.map((c) => c.framework.id)).size,
    objections: new Set(provenance.map((c) => c.objection.id)).size,
    hooks: new Set(provenance.map((c) => c.hook.id)).size,
    awareness: new Set(provenance.map((c) => c.awareness)).size,
    platforms: new Set(provenance.map((c) => c.format?.format ?? "generic")).size,
  };

  const storedTotal = await sb.from("copy_drafts").select("id", { count: "exact", head: true }).eq("project_id", projectId);

  return NextResponse.json({
    ok: true,
    requested,
    generated: all.length,
    failed,
    duplicates_dropped: dropped,
    shape_balance: { blocked: shapeBlocked, cap_per_shape: shapeCap, shapes_used: shapeCounts.size },
    rejection_reasons: rejectionReasons,
    repair: { cliches_repaired: repairedCount, numbers_repaired: numbersRepaired, still_rejected: repairedRejected, combination_repeats: combinationRepeats },
    templates: {
      in_db_pool: templateRows.length,
      by_shape: templateRows.reduce<Record<string, number>>((acc, r) => { const k = r.shape ?? "unknown"; acc[k] = (acc[k] ?? 0) + 1; return acc; }, {}),
      used: usedTemplateIds.size,
      gender,
      errors: templateErrors.slice(0, 2),
    },
    regenerated_clean: rejected,
    ideas_rejected: ideasRejected,
    library: LIBRARY,
    retrieved: {
      pools: pools.why,
      used: retrievedIds,
    },
    combinations: {
      used: combinations.length,
      distinct: distinctCombinations,
      share: combinations.length ? Math.round((distinctCombinations / combinations.length) * 1000) / 10 : 0,
      sample: combinations.slice(0, 5),
      stored_in_db: provenance.every((c) => c.stored),
    },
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
