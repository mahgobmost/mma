// The landing page built from the campaign, not from a form.
//
// The owner's rule is that the default path asks him for nothing: the promise comes from the
// brain, the hooks come from the copies already written, and the model fills the template's
// slots. The page is stored with the promise it was built from, whether it matched, and the
// violations found — a page that cannot be stored is a failure carrying its text, not a success.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../../lib/ai/provider";
import { isQuotaError } from "../../../../lib/ai/limits";
import { buildLandingPrompt, checkCampaignAgreement, parseSlots, type Campaign } from "../../../../lib/landing/build";
import { renderLanding, visibleSlotLabels } from "../../../../lib/landing/render";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let body: { projectId?: string; ctaHref?: string; imageUrl?: string };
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

  const project = await sb.from("projects").select("id,product_name,workspace_id,organization_id").eq("id", projectId).is("deleted_at", null).maybeSingle();
  if (project.error) return NextResponse.json({ ok: false, code: "project_read_failed", message: project.error.message }, { status: 400 });
  if (!project.data) return NextResponse.json({ ok: false, code: "project_not_found" }, { status: 404 });
  const row = project.data as { product_name: string | null; workspace_id: string; organization_id: string };

  const [brainRead, copiesRead, conflictsRead] = await Promise.all([
    sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", projectId).is("deleted_at", null),
    sb.from("copy_drafts").select("hook,core_promise").eq("project_id", projectId).order("created_at", { ascending: false }).limit(24),
    sb.from("brand_brain_conflicts").select("field,status,detail").eq("project_id", projectId).eq("status", "open").limit(20),
  ]);
  if (brainRead.error) return NextResponse.json({ ok: false, code: "brain_read_failed", message: brainRead.error.message }, { status: 400 });

  const brain = (brainRead.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown }>;
  const asText = (v: unknown) => (typeof v === "string" ? v : v === null ? "" : JSON.stringify(v));
  const promiseRow = brain.find((b) => `${b.section_key}.${b.field_key}` === "messaging.core_message") ?? brain.find((b) => `${b.section_key}.${b.field_key}` === "offers.offers");
  const promise = asText(promiseRow?.value).trim();
  if (!promise) {
    return NextResponse.json({ ok: false, code: "no_promise", message: "مفيش وعد كامبين في البرين — الصفحة لازم تقول نفس الوعد، فمفيش حاجة أبنيه عليها." }, { status: 409 });
  }

  const hooks = ((copiesRead.data ?? []) as Array<{ hook: string }>).map((c) => c.hook).filter(Boolean).slice(0, 8);
  const conflicts = ((conflictsRead.data ?? []) as Array<{ field: string; detail: string | null }>).map((c) => `${c.field}: ${c.detail ?? ""}`.trim());
  const campaign: Campaign = { promise, hooks, offerTerms: [], openConflicts: conflicts.length ? conflicts : ["الشحن"] };

  let cfAi: CloudflareAiBinding | undefined;
  try {
    const ctx = (globalThis as unknown as { __env__?: { AI?: CloudflareAiBinding } }).__env__;
    if (ctx?.AI && typeof ctx.AI.run === "function") cfAi = ctx.AI;
  } catch {
    cfAi = undefined;
  }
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
  const { system, prompt } = buildLandingPrompt(campaign, String(row.product_name ?? ""));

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

  const slots = parseSlots(text);
  if (!slots) {
    return NextResponse.json({ ok: false, code: "unusable_answer", message: "الموديل مرجّعش JSON بالحقول المطلوبة.", raw: text.slice(0, 800) }, { status: 502 });
  }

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
  const digits = (value: unknown) => Number(String(value ?? "").replace(/[^\d.]/g, ""));
  const price = digits(firstProduct?.price);
  const wasPrice = digits(firstProduct?.was_price ?? firstProduct?.compare_at);

  // The price the customer pays is `products.products.price`; `was_price` is what it was before. A
  // second number in the offers section that disagrees with it is a brain that says two prices, and
  // a page built on either one would be a guess. The merchant is asked to fix it instead.
  const offersText = [findField("offers.pricing_rules"), findField("offers.bundles")]
    .map((value) => asText(value))
    .join(" · ");
  const offerNumbers = [...offersText.matchAll(/(\d[\d.,]*)/g)]
    .map((match) => Number((match[1] ?? "").replace(/[,\s]/g, "")))
    .filter((value) => Number.isFinite(value) && value >= 10);
  const priceConflict =
    Number.isFinite(price) && price > 0 && offerNumbers.length > 0 && !offerNumbers.includes(price)
      ? offerNumbers[0]
      : null;
  if (priceConflict !== null) {
    return NextResponse.json(
      {
        ok: false,
        code: "price_conflict",
        projectId,
        message: `السعر في البراند برين مش متسق: المنتج ${price} والعروض ${priceConflict} — صحّح السعر قبل بناء اللاندنج.`,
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
        message: `البراند برين ناقص: ${missing.join(" · ")} — لازم يتكتبوا قبل بناء اللاندنج.`,
      },
      { status: 409 },
    );
  }

  const ctaHref = String(body.ctaHref ?? "").trim();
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
  });

  if (stored.error) {
    return NextResponse.json({ ok: false, code: "store_failed", message: `الصفحة اتولدت بس ماتخزنتش: ${stored.error.message}`, slots }, { status: 502 });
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
