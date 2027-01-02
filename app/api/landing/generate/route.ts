// The landing page built from the campaign, not from a form.
//
// The owner's rule is that the default path asks him for nothing: the promise comes from the
// brain, the hooks come from the copies already written, and the model fills the template's
// slots. The page is stored with the promise it was built from, whether it matched, and the
// violations found — a page that cannot be stored is a failure carrying its text, not a success.
import { NextResponse } from "next/server";
import { aiBinding } from "../../../../lib/ai/binding";
import { asText } from "../../../../lib/brand-brain/value";
import { priceConflict, priceNumber } from "../../../../lib/landing/price-conflict";
import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../../lib/ai/provider";
import { isQuotaError } from "../../../../lib/ai/limits";
import { buildLandingPrompt, checkCampaignAgreement, parseSlots, type Campaign } from "../../../../lib/landing/build";
import { renderLanding, visibleSlotLabels } from "../../../../lib/landing/render";
import { assemblePage, briefCacheKey, buildBriefPrompt, mergeAnswer, parseBriefAnswer, validateBrief, type Brief } from "../../../../lib/landing/brief";
import { DAILY_REQUEST_LIMIT, QUOTA_MESSAGE, dailyLimitState } from "../../../../lib/ai/limits";
import { issueSpendPermit, REFUSAL_STATUS } from "../../../../lib/ai/spend";
import { requestsToday } from "../../../../lib/ai/requests-today";
import { recordUsage } from "../../../../lib/ai/usage";
import { cookieWorkspace, resolveWorkspace } from "@/lib/api/workspace-choice";
import { humanError } from "@/lib/ui/error-text";
import { readAllowance } from "@/lib/org/quota";
import { refusalStatus } from "@/lib/org/quota";

export const dynamic = "force-dynamic";

/** المرحلة اللي البناء واقف فيها — بتتكتب في `debug` عشان الرمية تبقى معروفة المكان. */
type Trace = { stage: string };

export async function POST(request: Request) {
  // الشبكة والمنطقة الحرجة: أي استثناء جوه البناء كان بيطلع 500 بجسم فاضي، والشاشة مابتقولش حاجة
  // — الزر شغال والريكوست بيتبعت ومفيش لا بانر ولا كلمة. الرد هنا دايمًا فيه جملة، والسبب الحقيقي
  // بيتكتب في السجل مرة واحدة.
  const trace: Trace = { stage: "start" };
  try {
    return await handlePost(request, trace);
  } catch (thrown) {
    const reason = thrown instanceof Error ? thrown.message : String(thrown);
    // السطر اللي وقع فيه، من الـstack: الرسالة لوحدها بتقول «إيه» ومش «فين»، وده اللي خلّى العيب ده
    // يتكرر تلات مرات وإحنا بنصلّح المكان الغلط. السطر بيتكتب في السجل، وبيرجع في `debug` للقياس —
    // مش في الجملة اللي المستخدم بيقراها.
    const frame = thrown instanceof Error && thrown.stack ? (thrown.stack.split("\n")[1] ?? "").trim().slice(0, 160) : "";
    console.error("[landing/generate] البناء وقع:", reason, frame);
    return NextResponse.json(
      { ok: false, code: "generate_failed", message: `البناء وقع عندنا — جرّب تاني، ولو اتكرر ابعتلنا الوقت ده: ${reason.slice(0, 120)}`, debug: { stage: trace.stage, reason: reason.slice(0, 200), frame } },
      { status: 500 },
    );
  }
}

async function handlePost(request: Request, trace: Trace) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "السيرفر مش متظبط دلوقتي (إعدادات قاعدة البيانات ناقصة) — البناء ماحصلش. كلّمنا وابعتلنا الوقت ده." }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: { projectId?: string; ctaHref?: string; imageUrl?: string; mode?: string; brief?: Partial<Brief> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الطلب اللي وصل السيرفر مش مفهوم — البناء ماحصلش. جرّب من الأول، ولو اتكرر قولّي." }, { status: 400 });
  }
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // The second way into this route: a page assembled from a brief the merchant typed, rather than
  // from a campaign in the brain. Same route, same provider, same quota, same error vocabulary —
  // a second route would have meant a second quota and a second set of messages.
  if (String(body.mode ?? "") === "from-brief") {
    return generateFromBrief(sb, body.brief ?? {}, String(body.imageUrl ?? ""), {
      explicit: request.headers.get("x-workspace-id"),
      cookie: cookieWorkspace(request.headers.get("cookie")),
    });
  }

  const projectId = String(body.projectId ?? "").trim();
  if (!projectId) return NextResponse.json({ ok: false, code: "missing_project", message: "مفيش مشروع متحدد — افتح مشروع الأول وبعدها ابني اللاندنج." }, { status: 400 });

  trace.stage = "project_read";
  const project = await sb.from("projects").select("id,product_name,workspace_id,organization_id").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) return NextResponse.json({ ok: false, code: "project_read_failed", message: humanError(project.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  if (!project.data) return NextResponse.json({ ok: false, code: "project_not_found", message: "المشروع ده مش موجود (يمكن اتمسح أو مش من حقك) — افتح المشاريع واختار مشروع تاني." }, { status: 404 });
  const row = project.data as { product_name: string | null; workspace_id: string; organization_id: string };

  trace.stage = "brain_load";
  const [brainRead, copiesRead, conflictsRead] = await Promise.all([
    sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", projectId).is("deleted_at", null),
    sb.from("copy_drafts").select("hook,core_promise").eq("project_id", projectId).order("created_at", { ascending: false }).limit(24),
    sb.from("brand_brain_conflicts").select("field_a,description,status").eq("project_id", projectId).eq("status", "open").limit(20),
  ]);
  if (brainRead.error) return NextResponse.json({ ok: false, code: "brain_read_failed", message: humanError(brainRead.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 400 });
  // A conflict list that could not be read is not an empty list. The generator used to build the page
  // from the brain alone and never learn that two answers disagree — the one thing the page must not
  // do quietly. A read that fails stops the generation and says why.
  if (conflictsRead.error) {
    return NextResponse.json(
      { ok: false, code: "conflicts_read_failed", message: humanError(conflictsRead.error, "مقدرناش نقرا تعارضات البرين — مش هبني صفحة من غير ما أعرف إن كان فيه تعارض.") },
      { status: 400 },
    );
  }

  const brain = (brainRead.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown }>;
  const promiseRow = brain.find((b) => `${b.section_key}.${b.field_key}` === "messaging.core_message") ?? brain.find((b) => `${b.section_key}.${b.field_key}` === "offers.offers");
  const promise = asText(promiseRow?.value).trim();
  if (!promise) {
    // البرين الفاضي حالة متوقعة، مش 500: الرد بيقول الحالة بالأرقام وبيدّي الخطوة اللي بعدها، والشاشة
    // بتفتح بانر «إيه الناقص؟» عليه. `96` هو عدد الحقول اللي الكتالوج بيعرّفه.
    const filled = brain.filter((field) => asText(field.value).trim() !== "").length;
    return NextResponse.json(
      {
        ok: false,
        code: "brain_incomplete",
        message: `البرين لسه ناقص — ${filled} من 96 حقل مليان. املأ وعد الكامبين واسم المنتج والسعر الأول، وبعدها الصفحة تتبني من كلامك مش من اختراع.`,
        filled,
        fields_total: 96,
      },
      { status: 422 },
    );
  }

  // الفحص قبل الموديل، مش بعده: نداء على برين ناقص بيرجع صفحة مخترعة أو رد فاضي، وبيتصرف من الحصة.
  // الحقول الإجبارية بتتقرا هنا مرة واحدة، والرد بيقول الناقص بالاسم والعدد.
  // Every number on the page comes from this project's own brand brain. Nothing is written into the
  // code: the brand, the product name and the price are the merchant's, and when they are not there
  // the page is not built at all — a page with another shop's name on it is worse than no page.
  const findField = (key: string) => brain.find((b) => `${b.section_key}.${b.field_key}` === key)?.value;
  const brandName = asText(findField("company.brand_name")).trim();
  // The brain stores a list field as an array *or* as the JSON text of one, depending on how it was
  // written; both are the same answer, so both are read here instead of only the array.
  const firstOf = (value: unknown): Record<string, unknown> | undefined => {
    let parsed: unknown = value;
    if (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        return undefined;
      }
    }
    if (Array.isArray(parsed)) return (parsed[0] as Record<string, unknown> | undefined) ?? undefined;
    if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    return undefined;
  };
  const firstProduct = firstOf(findField("products.products"));
  const productName = String(firstProduct?.name ?? row.product_name ?? "").trim();
  // One reader for "what number is this", shared with the renderer: it understands the Arabic-Indic
  // digits the merchant actually types.
  const price = priceNumber(firstProduct?.price);
  const wasPrice = priceNumber(firstProduct?.was_price ?? firstProduct?.compare_at);

  // The price the customer pays is `products.products.price`; `was_price` is what it was before. A
  // second number in the offers section that disagrees with it is a brain that says two prices, and
  // a page built on either one would be a guess. The merchant is asked to fix it instead.
  const offersText = [findField("offers.pricing_rules"), findField("offers.bundles")]
    .map((value) => asText(value))
    .join(" · ");
  const conflict = priceConflict(price, offersText);
  if (conflict !== null) {
    return NextResponse.json(
      {
        ok: false,
        code: "price_conflict",
        projectId,
        message: `السعر في البراند برين مش متسق: المنتج ${price} والعروض ${conflict} — صحّح السعر قبل بناء اللاندنج.`,
      },
      { status: 409 },
    );
  }

  const missing: string[] = [];
  if (!productName) missing.push("اسم المنتج");
  if (!Number.isFinite(price) || price <= 0) missing.push("السعر");
  if (!brandName) missing.push("اسم البراند");
  if (missing.length) {
    return NextResponse.json(
      {
        ok: false,
        code: "brain_incomplete",
        projectId,
        filled: brain.filter((field) => asText(field.value).trim() !== "").length,
        fields_total: 96,
        message: `البراند برين ناقص: ${missing.join(" · ")} — لازم يتكتبوا قبل بناء اللاندنج. مش هنصرف نداء على برين ناقص، والحقول الناقصة دي هي اللي هتوقف الصفحة.`,
      },
      { status: 422 },
    );
  }

  const hooks = ((copiesRead.data ?? []) as Array<{ hook: string }>).map((c) => c.hook).filter(Boolean).slice(0, 8);
  const conflicts = ((conflictsRead.data ?? []) as Array<{ field_a: string | null; description: string | null }>)
    .map((c) => `${c.field_a ?? ""}: ${c.description ?? ""}`.trim())
    .filter(Boolean);
  const campaign: Campaign = { promise, hooks, offerTerms: [], openConflicts: conflicts.length ? conflicts : ["الشحن"] };

  let cfAi: CloudflareAiBinding | undefined;
  // The binding is on the request's Cloudflare context, never on a global the worker does not set.
  cfAi = (await aiBinding()) ?? undefined;
  // A provider that cannot be created is a sentence for the merchant, not an empty 500: this threw
  // outside the try below, so the screen showed nothing at all when no model key was configured.
  let provider: ReturnType<typeof createProvider>;
  try {
    provider = createProvider(process.env, cfAi);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { ok: false, code: err instanceof NoModelKeyError ? "no_model_key" : "provider_error", message: message.slice(0, 300) },
      { status: 400 },
    );
  }
  trace.stage = "prompt_build";
  const { system, prompt } = buildLandingPrompt(campaign, String(row.product_name ?? ""));

  // This is the generator the product actually uses, and it was the one route that asked nothing: it went
  // straight from the brain to the model while the free allowance was the thing paying for it. The gate is
  // asked here now, and `provider.generate` will not run without the permit it hands back.
  trace.stage = "quota";
  const today = await requestsToday(sb as never, row.workspace_id);
  if (today.error) {
    return NextResponse.json(
      { ok: false, code: "usage_read_failed", message: "مقدرناش نقرا عدّاد اليوم، فمش هنصرف نداء من غير ما نعرف الباقي." },
      { status: 500 },
    );
  }
  const allowance = await readAllowance(sb as never, row.organization_id);
  if (allowance.state === "refused") {
    return NextResponse.json({ ok: false, code: allowance.code, message: allowance.message }, { status: refusalStatus(allowance.code) });
  }
  const gate = issueSpendPermit({
    requestsToday: today.count,
    budget: allowance.budget,
    // The ids come from the server's own read of the project, never from the request body.
    record: (usage) => recordUsage(sb as never, { organizationId: row.organization_id, workspaceId: row.workspace_id, ...usage }),
  });
  if (!gate.ok) {
    return NextResponse.json(
      gate.refusal.code === "daily_limit_reached"
        ? { ok: false, code: "quota_exhausted", used: gate.refusal.used, limit: gate.refusal.limit, message: `الحصة اليومية للمولّد خلصت (${gate.refusal.used}/${gate.refusal.limit}). ${QUOTA_MESSAGE}` }
        : { ok: false, code: gate.refusal.code, message: gate.refusal.message },
      { status: gate.refusal.code === "daily_limit_reached" ? 409 : REFUSAL_STATUS },
    );
  }

  let text = "";
  try {
    trace.stage = "provider_call";
    const result = await provider.generate({ system, prompt, maxTokens: 1200 }, gate.permit);
    // الرد ممكن يوصل بلا نص (موديل رد بشكل مختلف، أو إجابة فاضية) — و`.trim()` على `undefined` كانت
    // بتوقع المسار كله. الرد الفاضي بيتقال، مش بيوقع.
    text = String(result.text ?? "").trim();
    if (!text) {
      return NextResponse.json(
        { ok: false, code: "empty_answer", message: "المولّد رجّع رد فاضي — مفيش صفحة اتكتبت. جرّب تاني، ولو اتكرر غيّر الموديل من الإعدادات." },
        { status: 502 },
      );
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 400 });
    if (isQuotaError(message)) return NextResponse.json({ ok: false, code: "quota_exhausted", message }, { status: 409 });
    return NextResponse.json({ ok: false, code: "model_error", message: message.slice(0, 300) }, { status: 502 });
  }

  const slots = parseSlots(text);
  if (!slots) {
    return NextResponse.json({ ok: false, code: "unusable_answer", message: "الموديل مرجّعش JSON بالحقول المطلوبة.", raw: text.slice(0, 800) }, { status: 502 });
  }

  const ctaHref = String(body.ctaHref ?? "").trim();
  trace.stage = "render";
  const check = checkCampaignAgreement(slots, campaign);
  const page = renderLanding(slots, {
    brandName,
    ctaHref,
    productName,
    imageUrl: typeof body.imageUrl === "string" && /^https?:\/\//.test(body.imageUrl) ? body.imageUrl : undefined,
    price: `${price.toLocaleString("en-US")} جنيه`,
    compareAt: Number.isFinite(wasPrice) && wasPrice > price ? `${wasPrice.toLocaleString("en-US")} جنيه` : "",
    bundles: [],
    shippingNote: "",
  });

  // A page that prints a slot's name is a form, not a page: that fails the build.
  const leaked = visibleSlotLabels(page.html);
  if (leaked.length) check.violations.push(`اسم_خانة_ظاهر: ${leaked.join(" · ")}`);

  trace.stage = "persist";
  const stored = await sb.from("landing_pages").insert({
    workspace_id: row.workspace_id,
    organization_id: row.organization_id,
    project_id: projectId,
    campaign_promise: promise,
    headline: slots.headline ?? "",
    subheadline: slots.subhead ?? "",
    body: { slots, html: page.html, omitted: page.omitted, questions: page.questions },
    promise_match: check.promiseMatch,
    violations: check.violations,
    conflicts: check.conflicts,
    model: provider.key,
  })
    // Read back: a refused insert answers with no rows and no error, and the answer would carry a page
    // that is not in the database — the merchant opens «الصفحات» and it is not there.
    .select("id");

  if (stored.error) {
    return NextResponse.json({ ok: false, code: "store_failed", message: `الصفحة اتولدت بس ماتخزنتش: ${humanError(stored.error, "مشكلة في القاعدة")}`, slots }, { status: 502 });
  }
  if (!((stored.data ?? []) as unknown[]).length) {
    return NextResponse.json(
      { ok: false, code: "store_refused", message: "الصفحة اتولدت بس ماتخزنتش — مفيش صف رجع من القاعدة. يا إما مش من حقك تضيف صفحة، يا إما البيانات مرفوضة.", slots },
      { status: 403 },
    );
  }

  return NextResponse.json({
    ok: true,
    promise,
    promise_match: check.promiseMatch,
    violations: check.violations,
    conflicts: check.conflicts,
    filled: Object.keys(slots).length,
    slots_total: 12,
    omitted: page.omitted,
    questions: page.questions,
    model: provider.key,
    headline: slots.headline ?? "",
  });
}

/**
 * The brief mode: a draft page, on demand, cached, and counted against the same daily allowance as
 * every other model call. The structure and the copy are built here from the brief and the corpus;
 * the model is asked only to phrase the slots the brief left empty, and its lines are refused when
 * they carry a number the brief never mentioned.
 */
async function generateFromBrief(
  sb: SupabaseClient<any, "public", "public", any, any>,
  briefInput: Partial<Brief>,
  imageUrl: string,
  /** Where the shop is named: the header the screen sent, and the cookie the person picked. */
  named: { explicit: string | null; cookie: string | null },
): Promise<Response> {
  const check = validateBrief(briefInput);
  if (!check.ok) {
    return NextResponse.json(
      { ok: false, code: "brief_incomplete", missing: check.missing, message: `البريف ناقص: ${check.missing.join(" · ")} — لازم يتكتبوا قبل التوليد.` },
      { status: 400 },
    );
  }
  const brief: Brief = {
    productName: String(briefInput.productName ?? "").trim(),
    // NaN مش صفر: `validateBrief` بيرفض السعر اللي مش رقم، والصفر كان بيعدّي كأنه «سعر مكتوب».
    price: Number(briefInput.price ?? NaN),
    wasPrice: Number.isFinite(Number(briefInput.wasPrice)) ? Number(briefInput.wasPrice) : undefined,
    audience: String(briefInput.audience ?? "").trim() || undefined,
    angle: String(briefInput.angle ?? "").trim() || undefined,
    awareness: String(briefInput.awareness ?? "").trim() || undefined,
    offer: {
      shipping: String(briefInput.offer?.shipping ?? "").trim(),
      cod: typeof briefInput.offer?.cod === "boolean" ? briefInput.offer.cod : String(briefInput.offer?.cod ?? "").trim(),
      returns: String(briefInput.offer?.returns ?? "").trim(),
      warranty: String(briefInput.offer?.warranty ?? "").trim(),
    },
    imageUrl: /^https?:\/\//.test(imageUrl) ? imageUrl : undefined,
  };

  const who = await sb.auth.getUser();
  if (who.error || !who.data.user) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });
  const memberRows = await sb.from("memberships").select("workspace_id,role").eq("user_id", who.data.user.id).is("deleted_at", null);
  if (memberRows.error) {
    return NextResponse.json({ ok: false, code: "membership_read_failed", message: "مقدرناش نتأكد من عضويتك — جرّبي تاني." }, { status: 500 });
  }
  // Same rule as every other write: the shop is named, then picked, then the only one — never «the first
  // membership», which on a second shop generation cached and charged the wrong one.
  const resolved = resolveWorkspace({
    explicit: named.explicit,
    cookie: named.cookie,
    memberships: ((memberRows.data ?? []) as Array<{ workspace_id?: string | null; role?: string | null }>).map((row) => ({
      workspaceId: String(row.workspace_id ?? ""),
      role: String(row.role ?? ""),
    })),
  });
  if (!resolved.ok) return NextResponse.json({ ok: false, code: resolved.code, message: resolved.message }, { status: resolved.status });
  const workspaceId = resolved.workspaceId;

  const cacheKey = briefCacheKey(brief);
  const cached = await sb
    .from("landing_brief_generations")
    .select("options,placeholders,sources,notes,model,created_at")
    .eq("workspace_id", workspaceId)
    .eq("cache_key", cacheKey)
    .maybeSingle();
  if (cached.data) {
    const row = cached.data as { options: unknown; placeholders: unknown; sources: unknown; notes: unknown; model: string | null; created_at: string };
    return NextResponse.json({
      ok: true,
      cached: true,
      cached_at: row.created_at,
      page: row.options,
      placeholders: row.placeholders,
      sources: row.sources,
      notes: row.notes,
      model: row.model,
    });
  }

  // The allowance is read before the model is asked, so a merchant who is out of quota gets a
  // sentence instead of a 429 from a provider he never chose. Two ceilings: the day's count for this
  // workspace, and the organization's month. The generator is the biggest spender in the product, so
  // it is the last place that may skip the budget — it used to be the only one that did.
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  const used = await sb
    .from("landing_brief_generations")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", workspaceId)
    .gte("created_at", dayStart.toISOString());
  if (used.error) {
    return NextResponse.json(
      { ok: false, code: "usage_read_failed", message: "مقدرناش نقرا عدّاد اليوم، فمش هنصرف نداء من غير ما نعرف الباقي." },
      { status: 500 },
    );
  }
  const space = await sb.from("workspaces").select("organization_id").eq("id", workspaceId).maybeSingle();
  if (space.error) {
    return NextResponse.json(
      { ok: false, code: "budget_read_failed", message: "مقدرناش نقرا سقف ميزانية المنظمة، فمش هنصرف نداء من غيره." },
      { status: 500 },
    );
  }
  const organizationId = String((space.data as { organization_id?: string | null } | null)?.organization_id ?? "");
  // The remaining allowance, from the one function that answers it. The budget and the spend are the
  // owner's numbers now (`0191`); a member learns how much is left and nothing else, and a `null` is
  // confirmed against the membership before it is read as «no ceiling».
  const allowance = await readAllowance(sb as never, organizationId);
  if (allowance.state === "refused") {
    return NextResponse.json({ ok: false, code: allowance.code, message: allowance.message }, { status: refusalStatus(allowance.code) });
  }
  // The response still reports the same counter it always reported: the day's number and its limit.
  const state = dailyLimitState(used.count ?? 0, DAILY_REQUEST_LIMIT);
  const gate = issueSpendPermit({
    requestsToday: state.used,
    // «Left» as the two numbers the gate reads: a ceiling equal to what is left, and nothing spent against it.
    budget: allowance.budget,
    record: (usage) => recordUsage(sb as never, { organizationId, workspaceId, ...usage }),
  });
  // The day's answer stays exactly what the generator already answered — same code, same status —
  // and the budget's answer is the one every other route gives.
  if (!gate.ok && gate.refusal.code === "daily_limit_reached") {
    return NextResponse.json(
      {
        ok: false,
        code: "quota_exhausted",
        used: gate.refusal.used,
        limit: gate.refusal.limit,
        message: `الحصة اليومية للمولّد خلصت (${gate.refusal.used}/${gate.refusal.limit}). ${QUOTA_MESSAGE}`,
      },
      { status: 409 },
    );
  }
  if (!gate.ok) return NextResponse.json({ ok: false, code: gate.refusal.code, message: gate.refusal.message }, { status: REFUSAL_STATUS });

  const assembly = assemblePage(brief);

  let cfAi: CloudflareAiBinding | undefined;
  // The binding is on the request's Cloudflare context, never on a global the worker does not set.
  cfAi = (await aiBinding()) ?? undefined;

  // The page exists before the model is asked, so a provider that is down or out of quota costs the
  // merchant the phrasing, not the page: what the brief and the library could say is still returned.
  let provider: ReturnType<typeof createProvider>;
  try {
    provider = createProvider(process.env, cfAi);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        ok: false,
        code: err instanceof NoModelKeyError ? "no_model_key" : "provider_error",
        message: message.slice(0, 300),
        page: { order: assembly.order, values: assembly.values, instances: assembly.instances },
        placeholders: assembly.placeholders,
        sources: assembly.sources,
        notes: assembly.notes,
        model: null,
      },
      { status: err instanceof NoModelKeyError ? 400 : 502 },
    );
  }

  const { system, prompt } = buildBriefPrompt(brief, assembly);
  let final = assembly;
  let model: string | null = null;
  let modelNote: string | null = null;
  try {
    const result = await provider.generate({ system, prompt, maxTokens: 700 }, gate.permit);
    model = provider.key;
    const answer = parseBriefAnswer(result.text.trim());
    if (answer) {
      final = mergeAnswer(assembly, answer, brief);
    } else {
      modelNote = "الموديل مرجّعش JSON مفهوم — الصفحة اتبنت من البريف والمكتبة بس، والخانات الفاضية زي ما هي.";
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (isQuotaError(message)) {
      return NextResponse.json(
        {
          ok: false,
          code: "quota_exhausted",
          message: `حصة المزوّد خلصت. ${QUOTA_MESSAGE}`,
          page: { order: assembly.order, values: assembly.values, instances: assembly.instances },
          placeholders: assembly.placeholders,
          sources: assembly.sources,
          notes: assembly.notes,
          model: null,
        },
        { status: 409 },
      );
    }
    modelNote = `صياغة الموديل فشلت (${message.slice(0, 160)}) — الصفحة اتبنت من البريف والمكتبة.`;
  }

  const notes = modelNote ? [...final.notes, modelNote] : final.notes;
  const options = { order: final.order, values: final.values, instances: final.instances };

  const stored = await sb.from("landing_brief_generations").insert({
    workspace_id: workspaceId,
    cache_key: cacheKey,
    options,
    placeholders: final.placeholders,
    sources: final.sources,
    notes,
    model,
  })
    // The cache is best-effort, but «best-effort» is not «unchecked»: a refused write says so in the notes
    // instead of leaving the next request to find nothing and pay for the same generation again.
    .select("id");
  if (stored.error || !((stored.data ?? []) as unknown[]).length) {
    // A cache that cannot be written costs a repeat, never the page.
    notes.push(`الصفحة اتولدت بس ماتخزنتش في الكاش: ${stored.error ? humanError(stored.error, "الكتابة مامشيتش") : "مفيش صف رجع من القاعدة"}`);
  }

  return NextResponse.json({
    ok: true,
    cached: false,
    page: options,
    placeholders: final.placeholders,
    sources: final.sources,
    notes,
    model,
    quota: { used: state.used + 1, limit: state.limit },
  });
}
