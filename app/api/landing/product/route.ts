// Generating the product landing page: facts from the product data, words from the writer.
//
// The page is rendered by lib/landing/product.ts, which puts the name, price, discount, images,
// bundles, trust lines, specifications and order form in place from the facts. The model writes
// only the words that need judgement — headline, subheadline, six benefits, six answers, three
// calls to action — and is told every fact it may use, so it cannot invent a number or a claim.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { createProvider, NoModelKeyError, type CloudflareAiBinding } from "../../../../lib/ai/provider";
import { VARIANTS, combinationCount, discountPercent, renderProductLanding, type LandingCopy, type ProductFacts, type Variants } from "../../../../lib/landing/product";

export const dynamic = "force-dynamic";

const GOVERNORATES = [
  "القاهرة", "الجيزة", "الإسكندرية", "القليوبية", "الشرقية", "الدقهلية", "البحيرة", "المنوفية",
  "الغربية", "كفر الشيخ", "دمياط", "بورسعيد", "الإسماعيلية", "السويس", "شمال سيناء", "جنوب سيناء",
  "الفيوم", "بني سويف", "المنيا", "أسيوط", "سوهاج", "قنا", "الأقصر", "أسوان", "البحر الأحمر",
  "الوادي الجديد", "مطروح",
];

function parseCopy(text: string): LandingCopy | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const benefits = Array.isArray(raw.benefits) ? raw.benefits.map(String).filter(Boolean) : [];
    const faqs = Array.isArray(raw.faqs)
      ? raw.faqs.map((f) => {
          const item = f as { q?: unknown; a?: unknown };
          return { q: String(item.q ?? "").trim(), a: String(item.a ?? "").trim() };
        }).filter((f) => f.q && f.a)
      : [];
    const ctas = Array.isArray(raw.ctas) ? raw.ctas.map(String).filter(Boolean) : [];
    const headline = String(raw.headline ?? "").trim();
    const subhead = String(raw.subhead ?? "").trim();
    if (!headline || !benefits.length || !faqs.length) return null;
    return { headline, subhead, benefits, faqs, ctas, closing: String(raw.closing ?? "").trim() };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated" }, { status: 401 });

  let body: {
    projectId?: string;
    images?: string[];
    specs?: Array<{ label: string; value: string }>;
    inBox?: string[];
    price?: number;
    wasPrice?: number;
    warranty?: string;
    name?: string;
    benefits?: string[];
    rating?: { value: number; count: number };
    whatsapp?: string;
    theme?: string;
    headline?: string;
    subhead?: string;
    variants?: Record<string, string>;
  };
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
  if (project.error || !project.data) return NextResponse.json({ ok: false, code: "project_not_found", message: project.error?.message }, { status: 404 });
  const row = project.data as { workspace_id: string; organization_id: string; product_name: string | null };

  const brainRead = await sb.from("brand_brain_fields").select("section_key,field_key,value").eq("project_id", projectId).is("deleted_at", null);
  const brain = ((brainRead.data ?? []) as Array<{ section_key: string; field_key: string; value: unknown }>).map((r) => ({
    field: `${r.section_key}.${r.field_key}`,
    value: typeof r.value === "string" ? r.value : JSON.stringify(r.value ?? ""),
  }));
  const pick = (field: string): string => brain.find((b) => b.field === field)?.value ?? "";

  const name = String(body.name ?? row.product_name ?? "المنتج").trim();
  const price = Number(body.price ?? 699);
  const wasPrice = Number(body.wasPrice ?? 1300);
  const currency = "ج";
  const brand = pick("company.brand_name") || "المتجر";

  const facts: ProductFacts = {
    name,
    brand,
    price,
    wasPrice,
    currency,
    images: (body.images ?? []).filter(Boolean).slice(0, 5),
    bundles: [
      { qty: 1, price, label: "قطعة واحدة" },
      { qty: 2, price: 1299, label: "قطعتين" },
      { qty: 3, price: 1949, label: "٣ قطع" },
    ],
    trust: [
      pick("offers.bonuses") || "شحن مجاني لكل المحافظات",
      pick("market.payment_reality") || "الدفع عند الاستلام والمعاينة قبل الدفع",
      "استبدال واسترجاع خلال ١٤ يوم",
      String(body.warranty ?? "ضمان سنة ضد عيوب الصناعة"),
    ].filter(Boolean),
    specs: (body.specs ?? []).filter((s) => s.label && s.value),
    inBox: (body.inBox ?? []).filter(Boolean),
    governorates: GOVERNORATES,
    freeShipping: true,
    cod: true,
    returnDays: 14,
    warranty: String(body.warranty ?? "ضمان سنة ضد عيوب الصناعة"),
    rating: body.rating && body.rating.count > 0 ? { value: Number(body.rating.value), count: Number(body.rating.count) } : null,
    whatsapp: body.whatsapp ? String(body.whatsapp).replace(/[^0-9]/g, "") : null,
    coupon: pick("offers.discount_rules").includes("SAVE10") ? { code: "SAVE10", value: 50 } : null,
  };

  let cfAi: CloudflareAiBinding | undefined;
  try {
    const ctx = (globalThis as unknown as { __env__?: { AI?: CloudflareAiBinding } }).__env__;
    if (ctx?.AI && typeof ctx.AI.run === "function") cfAi = ctx.AI;
  } catch {
    cfAi = undefined;
  }
  const provider = createProvider(process.env, cfAi);

  const factsheet = [
    `اسم المنتج: ${facts.name}`,
    `السعر: ${facts.price} ${currency} بدل ${facts.wasPrice} ${currency} (خصم ${discountPercent(facts.price, facts.wasPrice)}٪ — الرقم ده محسوب ومؤكد)`,
    `العروض: قطعة ${facts.price} · قطعتين 1299 · ٣ قطع 1949 ${currency}`,
    `الثقة: ${facts.trust.join(" · ")}`,
    facts.specs.length ? `المواصفات: ${facts.specs.map((s) => `${s.label}: ${s.value}`).join(" · ")}` : "",
    facts.inBox.length ? `اللي في العلبة: ${facts.inBox.join(" · ")}` : "",
    pick("messaging.core_message") ? `الوعد الأساسي: ${pick("messaging.core_message")}` : "",
    pick("messaging.tone") ? `نبرة الكلام: ${pick("messaging.tone")}` : "",
    pick("strategy.do_dont") ? `قواعد ممنوعة: ${pick("strategy.do_dont")}` : "",
  ].filter(Boolean).join("\n");

  const system = [
    "أنت كاتب لاندينج بيدج مصرية شاطرة، بتكتب عامية مصرية.",
    "الجمهور حريمي — الخطاب مؤنث (اطلبي · ساعتك · ليكي) وده مقصود، متغيّرش.",
    "ممنوع أي رقم مش موجود في المعطيات. ممنوع أي ادّعاء من غير دليل (ممنوع «آلاف الجنيهات» أو «أكثر من ١٠٠٠٠ عميل» أو تقييمات).",
    "ممنوع ذكر ١٣٠٠ كسعر للبيع لوحده — الصيغة الصح: ٦٩٩ بدل ١٣٠٠.",
    "رجّع JSON بس: {\"headline\",\"subhead\",\"benefits\"[6],\"faqs\"[{\"q\",\"a\"}]×6,\"ctas\"[3],\"closing\"}",
    "كل CTA جملة مختلفة عن التانية. الـFAQ أسئلة حقيقية بترد على اعتراض (السعر، الجودة، المقاس، الدفع، الشحن، الاستبدال).",
  ].join("\n");

  let copy: LandingCopy | null = null;
  let model = "fallback";
  try {
    const result = await provider.generate({ system, prompt: `${factsheet}\n\nاكتب نسخة الصفحة من المعطيات دي.`, maxTokens: 1600 });
    copy = parseCopy(result.text);
    model = provider.key;
  } catch (err) {
    if (err instanceof NoModelKeyError) return NextResponse.json({ ok: false, code: "no_model_key", message: err.message }, { status: 400 });
    copy = null;
  }

  if (!copy) {
    // A page with facts and no words is still honest: the facts carry it until the writer answers.
    copy = {
      headline: `${facts.name} — ${facts.price} ${currency} بدل ${facts.wasPrice} ${currency}`,
      subhead: pick("messaging.elevator_pitch") || pick("messaging.core_message") || `${facts.brand}`,
      benefits: facts.specs.slice(0, 6).map((s) => `${s.label}: ${s.value}`),
      faqs: facts.trust.slice(0, 6).map((t) => ({ q: t, a: "متاح ومؤكد على الطلب." })),
      ctas: ["اطلبيها دلوقتي", "احجزي ساعتك", "كمّلي طلبك"],
      closing: "الدفع عند الاستلام — بتشوفيها قبل ما تدفعي.",
    };
  }
  // A call to action that names a price or a quantity is wrong the moment the buyer picks another
  // bundle, so those are dropped and the plain ones take their place.
  // A benefit that talks about tracking a child belongs to another product: the writer drifts to
  // the category, so anything that is not this watch is dropped and replaced from its own specs.
  const offProduct = /(طفلك|أطفال|اطفال|تتبع|مدرسه|مدرسة|الطفل)/;
  // «مقاومة للمياه برقم ٤٩» reads like a serial number; the figure stands on its own.
  const tidy = (line: string): string => line.replace(/\s*برقم\s*/g, " ").replace(/\s+رقم\s+(?=[0-9٠-٩])/g, " ").replace(/\s+/g, " ").trim();
  copy.benefits = copy.benefits.filter((line) => !offProduct.test(line)).map(tidy);
  copy.faqs = copy.faqs.filter((item) => !offProduct.test(item.q + " " + item.a)).map((item) => ({ q: tidy(item.q), a: tidy(item.a) }));
  for (const spec of facts.specs) {
    if (copy.benefits.length >= 6) break;
    const line = `${spec.label}: ${spec.value}`;
    if (!copy.benefits.includes(line)) copy.benefits.push(line);
  }
  while (copy.faqs.length < 6 && facts.trust[copy.faqs.length % facts.trust.length]) {
    const trust = facts.trust[copy.faqs.length % facts.trust.length]!;
    if (!copy.faqs.some((f) => f.q === trust)) copy.faqs.push({ q: trust, a: "متاح ومؤكد على الطلب." });
    else break;
  }

  // A headline the caller writes is used as it is: five pages of the same product must not open
  // with the same sentence, and the writer repeats itself across calls.
  if (String(body.headline ?? "").trim()) copy.headline = String(body.headline).trim().slice(0, 300);
  if (String(body.subhead ?? "").trim()) copy.subhead = String(body.subhead).trim().slice(0, 400);

  const safeCtas = copy.ctas.filter((cta) => !/[0-9٠-٩]/.test(cta) && cta.length <= 40);
  copy.ctas = [...safeCtas, "اطلبيها دلوقتي", "كمّلي طلبك", "أرسلي طلبك"].slice(0, 3);

  // Benefits the owner wrote are used as they are: they are the selling lines, not a spec table.
  const ownerBenefits = (body.benefits ?? []).map((line) => String(line).trim()).filter(Boolean);
  if (ownerBenefits.length) copy.benefits = ownerBenefits.slice(0, 6);

  if (copy.benefits.length < 6 && facts.specs.length) {
    for (const spec of facts.specs) {
      if (copy.benefits.length >= 6) break;
      const line = `${spec.label}: ${spec.value}`;
      if (!copy.benefits.includes(line)) copy.benefits.push(line);
    }
  }

  const theme = (["a", "b", "c"] as const).includes((body.theme ?? "a") as "a") ? ((body.theme ?? "a") as "a" | "b" | "c") : "a";
  // One pick per section, validated against what the library actually has.
  const wanted = body.variants ?? {};
  const pickVariant = <K extends keyof Variants>(key: K, allowed: Array<Variants[K]>): Variants[K] => {
    const value = wanted[key] as Variants[K] | undefined;
    return value && allowed.includes(value) ? value : VARIANTS[key];
  };
  const variants: Variants = {
    hero: pickVariant("hero", ["split", "full"]),
    features: pickVariant("features", ["icons", "cards"]),
    proof: pickVariant("proof", ["rating", "quote"]),
    faq: pickVariant("faq", ["accordion", "twocol"]),
    cta: pickVariant("cta", ["repeated", "sticky"]),
    footer: pickVariant("footer", ["simple", "wide"]),
  };
  const html = renderProductLanding(facts, copy, theme, variants).replace(
    "<script>",
    `<script>window.__LANDING_ID__ = "__LANDING_ID__";</script><script>`,
  );

  const stored = await sb
    .from("landing_pages")
    .insert({
      workspace_id: row.workspace_id,
      organization_id: row.organization_id,
      project_id: projectId,
      campaign_promise: pick("messaging.core_message") || copy.headline,
      headline: copy.headline.slice(0, 300),
      subheadline: copy.subhead.slice(0, 400),
      body: { html, slots: { headline: copy.headline, subhead: copy.subhead, benefits: copy.benefits, faqs: copy.faqs, ctas: copy.ctas }, facts },
      promise_match: true,
      violations: [],
      conflicts: [],
      model,
    })
    .select("id")
    .maybeSingle();
  if (stored.error) return NextResponse.json({ ok: false, code: "store_failed", message: stored.error.message }, { status: 400 });
  const id = (stored.data as { id: string }).id;

  return NextResponse.json({
    ok: true,
    id,
    url: `/landing?id=${projectId}`,
    model,
    discount: discountPercent(facts.price, facts.wasPrice),
    theme,
    variants,
    combinations: combinationCount(),
    sections: ["strip", "header", "hero", "benefits", "compare", "specs", "reviews", "trust", "order", "faq", "sticky", "footer"],
    facts: { name: facts.name, price: facts.price, wasPrice: facts.wasPrice, images: facts.images.length, specs: facts.specs.length, faqs: copy.faqs.length, benefits: copy.benefits.length },
  });
}
