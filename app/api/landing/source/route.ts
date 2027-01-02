// Creating a product's landing source from the editor: the merchant types the product's own facts,
// the route stores them as a landing source row, and the editor then edits and publishes it.
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { NextResponse } from "next/server";
import { parseMoney, parseScrapedMoney } from "@/lib/store/price";
import { roundMoney } from "@/lib/money/round";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { activeWorkspaceId } from "../../../../lib/workspaces/active";
import { humanError, humanWriteError } from "@/lib/ui/error-text";
import { rateLimit } from "@/lib/gateway/route-limit";

export const dynamic = "force-dynamic";

type Body = {
  /** The project the page belongs to; the newest one in the workspace when it is left out. */
  projectId?: string;
  name?: string;
  price?: number;
  wasPrice?: number;
  headline?: string;
  subhead?: string;
  benefits?: string[];
  faqs?: Array<{ q: string; a: string }>;
  images?: string[];
  specs?: Array<{ label: string; value: string }>;
  /**
   * The smaller copies of each photo, keyed by the photo's own URL and then by the width they were
   * made for. The browser resizes before it uploads, so the page can carry a real srcset; a page made
   * without them keeps one size and still works.
   */
  imageVariants?: unknown;
  /**
   * The editor's own settings for the new page, when something already chose them: the brief generator
   * returns an order, a set of values and their instances, and a page that opens in the editor without
   * them opens as the schema's defaults — which reads as if the generation never happened.
   */
  options?: unknown;
  cod?: boolean;
  returnDays?: number;
  freeShipping?: boolean;
  governorates?: string[];
  storeUrl?: string;
};

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured" }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  // The limit runs before the token is read: a flood that never signs in is still a flood, and a
  // guard placed after the auth check only counts the callers who already have an account.
  const blocked = rateLimit(request, "/api/landing/source");
  if (blocked) return blocked;
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body" }, { status: 400 });
  }
  const name = String(body.name ?? "").trim();
  const storeUrl = String(body.storeUrl ?? "").trim();
  if (storeUrl && !/^https?:\/\/[^\s]+$/i.test(storeUrl)) {
    return NextResponse.json({ ok: false, code: "bad_store_url", message: "لينك المتجر لازم يبدأ بـhttp" }, { status: 400 });
  }
  // من غير سعر = مفيش سعر، مش «صفر جنيه»: الرقم الغائب بيرجع `null` والرفض بيقوله.
  const price = parseScrapedMoney(body.price ?? null);
  if (!name || price === null || !(price > 0)) return NextResponse.json({ ok: false, code: "missing_name_or_price" }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // Whose page is this? The caller's own workspace and project. This used to be cloned from a
  // template row living in the owner's workspace: no other tenant can read that row (and should not),
  // so every workspace but the owner's got `template_missing`.
  const { id: workspaceId, error: wsError } = await activeWorkspaceId(sb as unknown as Parameters<typeof activeWorkspaceId>[0]);
  if (wsError || !workspaceId) {
    return NextResponse.json({ ok: false, code: "no_workspace", message: wsError ?? "مفيش مساحة عمل مرتبطة بحسابك." }, { status: 400 });
  }
  // المشروع مصدر متجر: الإنشاء بيعدّل عليه، فالتعديل مطلوب مش العضوية.
  {
    const allowed = await requireEditor(request, workspaceId);
    if (!allowed.ok) return allowed.response;
  }
  const wanted = String(body.projectId ?? "").trim();
  const projectRead = wanted
    ? await sb.from("projects").select("id,workspace_id,organization_id").eq("id", wanted).eq("workspace_id", workspaceId).is("deleted_at", null).maybeSingle()
    : await sb
        .from("projects")
        .select("id,workspace_id,organization_id")
        .eq("workspace_id", workspaceId)
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
  if (projectRead.error) {
    return NextResponse.json({ ok: false, code: "project_read_failed", message: humanError(projectRead.error, "مقدرناش نكمّل الطلب — جرّب تاني.") }, { status: 500 });
  }
  const project = projectRead.data as { id: string; workspace_id: string; organization_id: string } | null;
  if (!project) {
    return NextResponse.json(
      { ok: false, code: "no_project", message: "مفيش مشروع في المساحة — اعمل مشروع الأول من شاشة «المشاريع»، وبعدها ابني اللاندنج." },
      { status: 409 },
    );
  }

  // The struck-through price is money like any other: a quarter more, to the piastre.
  // The struck price is the merchant's own number or there is none. It used to be `price × 1.25` when she
  // stated nothing: the page then printed a price nobody charged and a «20% خصم» badge computed from it —
  // an invented discount on a cash-on-delivery page.
  const wasPrice = parseScrapedMoney(body.wasPrice ?? null);
  const benefits = (body.benefits ?? []).map((line) => String(line).trim()).filter(Boolean).slice(0, 6);
  const faqs = (body.faqs ?? []).filter((item) => item && item.q && item.a).slice(0, 6);
  const images = (body.images ?? []).map((src) => String(src).trim()).filter(Boolean);
  // Only the photos this page actually lists keep their smaller copies, and only over https: a key
  // that is not one of the page's own images would put a stranger's URL into the page's srcset.
  const variantsIn = body.imageVariants && typeof body.imageVariants === "object" && !Array.isArray(body.imageVariants)
    ? (body.imageVariants as Record<string, unknown>)
    : {};
  const imageVariants: Record<string, { "480"?: string; "800"?: string }> = {};
  for (const src of images) {
    const raw = variantsIn[src];
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry: { "480"?: string; "800"?: string } = {};
    for (const width of ["480", "800"] as const) {
      const value = (raw as Record<string, unknown>)[width];
      if (typeof value === "string" && /^https?:\/\//i.test(value.trim())) entry[width] = value.trim();
    }
    if (Object.keys(entry).length) imageVariants[src] = entry;
  }

  const facts = {
    name,
    brand: "",
    price,
    wasPrice,
    currency: "EGP",
    images,
    ...(Object.keys(imageVariants).length ? { imageVariants } : {}),
    bundles: [
      { qty: 1, price, label: "عبوة واحدة" },
      { qty: 2, price: roundMoney(price * 1.9), label: "عبوتين" },
      { qty: 3, price: roundMoney(price * 2.7), label: "3 عبوات" },
    ],
    trust: [
      body.cod === false ? "الدفع أونلاين" : "الدفع عند الاستلام",
      `استبدال خلال ${body.returnDays ?? 14} يوم`,
      body.freeShipping ? "شحن مجاني" : "الشحن حسب المحافظة",
    ],
    specs: (body.specs ?? []).filter((s) => s && s.label).map((s) => ({ label: String(s.label), value: String(s.value) })),
    inBox: [name],
    governorates: body.governorates ?? ["القاهرة", "الجيزة", "الإسكندرية", "المنصورة", "أسيوط"],
    freeShipping: body.freeShipping ?? false,
    cod: body.cod !== false,
    returnDays: body.returnDays ?? 14,
    warranty: "",
    rating: null,
    whatsapp: null,
    coupon: null,
    stock: null,
    ...(storeUrl ? { storeUrl } : {}),
  };

  const slots = {
    headline: body.headline?.trim() || name,
    subhead: body.subhead?.trim() || "",
    benefit_1: benefits[0] ?? "",
    benefit_2: benefits[1] ?? "",
    benefit_3: benefits[2] ?? "",
    proof: "",
    offer: "",
    price: "",
    guarantee: facts.trust[1] ?? "",
    faq_1: faqs[0]?.q ?? "",
    faq_2: faqs[1]?.q ?? "",
    cta: "اطلبيه دلوقتي",
    benefits,
    faqs,
    ctas: ["اطلبيه دلوقتي"],
    closing: "الدفع عند الاستلام — بتشوفيها قبل ما تدفعي.",
  };

  // Only a plain settings object gets through, and only flat values: the editor reads its fields by
  // name, and a nested object in a text field would print as [object Object] on the page.
  const options = (() => {
    const raw = body.options;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      if (Object.keys(clean).length >= 400) break;
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") clean[key] = value;
      else if (Array.isArray(value) && value.every((item) => typeof item === "string")) clean[key] = value;
      else if (value && typeof value === "object" && !Array.isArray(value)) {
        // `instances` and `sectionCss` are the two the editor stores as objects, keyed by section.
        const nested = Object.entries(value as Record<string, unknown>).filter(([, inner]) => inner && typeof inner === "object" && !Array.isArray(inner));
        if (nested.length === Object.keys(value as Record<string, unknown>).length) clean[key] = value;
      }
    }
    return Object.keys(clean).length ? clean : null;
  })();

  // The id comes from here, so the editor has something to point at the moment the row exists. The insert
  // is still read back: a refused insert answers with no rows and no error, and an editor pointing at an
  // id that was never written is a page that opens empty and saves nowhere. Members read `landing_pages`
  // on every page screen in this app, and `landing/publish` already reads its own write back the same way.
  const id = crypto.randomUUID();
  const insert = await sb.from("landing_pages").insert({
    id,
    workspace_id: project.workspace_id,
    organization_id: project.organization_id,
    project_id: project.id,
    campaign_promise: slots.headline,
    headline: slots.headline,
    subheadline: slots.subhead,
    promise_match: true,
    violations: [],
    conflicts: [],
    model: "editor",
    body: options ? { facts, slots, options } : { facts, slots },
  }).select("id");

  if (insert.error) {
    return NextResponse.json({ ok: false, code: "insert_failed", message: humanWriteError(insert.error) }, { status: 500 });
  }
  if (!((insert.data ?? []) as unknown[]).length) {
    return NextResponse.json(
      { ok: false, code: "insert_refused", message: "الصفحة ماتعملتش — مفيش صف رجع من القاعدة. يا إما مش من حقك تعمل صفحة، يا إما البيانات مرفوضة." },
      { status: 403 },
    );
  }
  return NextResponse.json({ ok: true, id });
}
