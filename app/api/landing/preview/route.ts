// The editor's live preview: the same page the publisher would build, rendered from a stored
// page's own facts and words with a different set of options, and never stored.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { renderLanding, type RenderOptions } from "../../../../lib/landing/render-options";
import { ORDER_PRESETS, type SectionKey } from "../../../../lib/landing/options";
import type { LandingCopy, ProductFacts } from "../../../../lib/landing/product";
import { applyCopyOverrides } from "../../../../lib/landing/copy";
import { rateMap, type ShippingRow } from "../../../../lib/orders/shipping";

export const dynamic = "force-dynamic";

export function optionsFromParams(params: URLSearchParams): Partial<RenderOptions> {
  const str = (key: string, fallback: string): string => params.get(key) ?? fallback;
  const num = (key: string, fallback: number): number => {
    const raw = params.get(key);
    const value = raw === null ? NaN : Number(raw);
    return Number.isFinite(value) ? value : fallback;
  };
  const bool = (key: string, fallback: boolean): boolean => {
    const raw = params.get(key);
    if (raw === null) return fallback;
    return raw !== "false";
  };
  const order = params.get("order");
  return {
    theme: str("theme", "b") as RenderOptions["theme"],
    font: str("font", "cairo") as RenderOptions["font"],
    hero: str("hero", "full") as RenderOptions["hero"],
    gallery: str("gallery", "thumbs") as RenderOptions["gallery"],
    features: str("features", "cards") as RenderOptions["features"],
    proof: str("proof", "rating") as RenderOptions["proof"],
    faq: str("faq", "accordion") as RenderOptions["faq"],
    cta: str("cta", "sticky") as RenderOptions["cta"],
    footer: str("footer", "wide") as RenderOptions["footer"],
    checkout: str("checkout", "one") as RenderOptions["checkout"],
    buttonSize: str("buttonSize", "lg") as RenderOptions["buttonSize"],
    buttonRadius: str("buttonRadius", "soft") as RenderOptions["buttonRadius"],
    buttonTone: str("buttonTone", "solid") as RenderOptions["buttonTone"],
    policy: str("policy", "accordion") as RenderOptions["policy"],
    palette: str("palette", "navy"),
    order: order ? (order.split(",").filter(Boolean) as SectionKey[]) : ORDER_PRESETS.classic!.order,
    headlineIndex: num("headlineIndex", 0),
    subheadIndex: num("subheadIndex", 0),
    offerIndex: num("offerIndex", 0),
    ctaIndex: num("ctaIndex", 0),
    trustIndex: num("trustIndex", 0),
    closingIndex: num("closingIndex", 0),
    fontSize: num("fontSize", 16),
    radius: num("radius", 12),
    heroImage: num("heroImage", 0),
    bgColor: params.get("bgColor") ?? undefined,
    accentColor: params.get("accentColor") ?? undefined,
    inkColor: params.get("inkColor") ?? undefined,
    badgeColor: params.get("badgeColor") ?? undefined,
    showRating: bool("showRating", true),
    showWhatsapp: bool("showWhatsapp", true),
    showSticky: bool("showSticky", true),
    askAddress: bool("askAddress", true),
    video: params.get("video") || null,
    // Per-element typography travels as its own keys, so the preview shows exactly what publish would.
    ...((): Record<string, string | number> => {
      const out: Record<string, string | number> = {};
      for (const element of ["h1", "sub", "price", "badge", "btn", "trust"]) {
        const size = num(`${element}Size`, NaN);
        if (Number.isFinite(size)) out[`${element}Size`] = size;
        const weight = params.get(`${element}Weight`);
        if (weight) out[`${element}Weight`] = weight;
        const colorKey = element === "badge" ? "badgeColor2" : `${element}Color`;
        const color = params.get(colorKey);
        if (color) out[colorKey] = color;
      }
      return out;
    })(),
    containerWidth: num("containerWidth", 1000),
    heroAlign: (params.get("heroAlign") === "center" ? "center" : "right") as RenderOptions["heroAlign"],
    featuresColumns: (params.get("featuresColumns") === "3" ? 3 : 2) as RenderOptions["featuresColumns"],
    showBadge: bool("showBadge", true),
    showWasPrice: bool("showWasPrice", true),
    showTrustLine: bool("showTrustLine", true),
    showCountdown: bool("showCountdown", true),
    showStock: bool("showStock", true),
    offerEndsAt: params.get("offerEndsAt") ?? "",
    metaPixelId: params.get("metaPixelId") ?? "",
    tiktokPixelId: params.get("tiktokPixelId") ?? "",
    ga4Id: params.get("ga4Id") ?? "",
    // Wave one of the imported settings travels the same way, so the preview matches publish.
    lineColor: params.get("lineColor") ?? undefined,
    panelColor: params.get("panelColor") ?? undefined,
    softColor: params.get("softColor") ?? undefined,
    linkColor: params.get("linkColor") ?? undefined,
    btnHoverColor: params.get("btnHoverColor") ?? undefined,
    ...((): Record<string, number> => {
      const out: Record<string, number> = {};
      for (const key of ["h1LineHeight", "h1Spacing", "subLineHeight", "subSpacing", "sectionPad"]) {
        const value = num(key, NaN);
        if (Number.isFinite(value)) out[key] = value;
      }
      return out;
    })(),
  };
}

export async function GET(request: Request) {
  if (!isConfigured) return new Response("not configured", { status: 500 });
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) return new Response("missing id", { status: 400 });
  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const read = await sb.from("landing_pages").select("workspace_id,body").eq("id", id).maybeSingle();
  const page = read.data as { workspace_id?: string; body?: { html?: string; slots?: LandingCopy; facts?: ProductFacts } } | null;
  const body = page?.body;
  if (!body?.slots || !body?.facts) return new Response("source page not found", { status: 404 });

  // The shipping table the form will show. The preview is opened by anyone holding the page id, so the
  // rates are read with the service key when the environment has one — a preview must not disagree with
  // the published page about what delivery costs. Without the key the rates stay at the page's own
  // published numbers, which is what the merchant already saw.
  const serviceKey = (process.env.SUPABASE_SERVICE_KEY ?? "").trim();
  const reader = serviceKey ? createClient(SUPABASE_URL, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } }) : sb;
  let shipping: Record<string, number> | undefined;
  if (page?.workspace_id) {
    const rates = await reader.from("shipping_rates").select("governorate,price").eq("workspace_id", page.workspace_id);
    if (!rates.error) shipping = rateMap(rates.data as ShippingRow[] | null);
  }

  const slots = applyCopyOverrides(body.slots, Object.fromEntries(url.searchParams.entries()));
  const { html, gates } = renderLanding(body.facts, slots, bankFromSlots(slots, body.facts), { ...optionsFromParams(url.searchParams), shipping });
  const failed = gates.filter((g) => !g.ok);
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-gates": `${gates.length - failed.length}/${gates.length}`,
      "x-gates-failed": failed.map((g) => g.gate).join(","),
    },
  });
}

/** The stored copy is the bank's first entry; the rest of the variants come from the same facts. */
export function bankFromSlots(slots: LandingCopy, facts: ProductFacts): Record<"headline" | "subhead" | "offer" | "cta" | "trust" | "closing", string[]> {
  const off = facts.wasPrice > facts.price ? Math.round(((facts.wasPrice - facts.price) / facts.wasPrice) * 100) : 0;
  const price = `${facts.price} ${facts.currency}`;
  const was = `${facts.wasPrice} ${facts.currency}`;
  const inBox = facts.inBox.join(" · ");
  return {
    headline: [slots.headline, `${facts.name} بـ${price} بدل ${was} — والشحن لحد باب البيت`, `${facts.name} بـ${price} جنيه بدل ${was} — الخصم ${off}%`, `${facts.name}: تصميم عصري وبطارية يوم كامل وبـ${price} جنيه`, `اطلبي ${facts.name} النهاردة بـ${price} بدل ${was} واستلميها في بيتك`, `${facts.name} — ${price} جنيه بدل ${was}، والدفع عند الاستلام`],
    subhead: [slots.subhead, "شحن مجاني لكل المحافظات · الدفع عند الاستلام · استبدال خلال ١٤ يوم", "بتشوفيها قبل ما تدفعي — الدفع عند الاستلام لكل المحافظات", `ضمان سنة ضد عيوب الصناعة واسترجاع خلال ١٤ يوم من الاستلام`, inBox ? `في العلبة: ${inBox}` : `التوصيل في ٢–٥ أيام عمل`, `خصم ${off}% — السعر ${price} جنيه بدل ${was}`],
    offer: [`قطعة واحدة ${price} · قطعتين أوفر · ٣ قطع أوفر — والدفع عند الاستلام`, `السعر ${price} بدل ${was} — خصم ${off}% محسوب من سعر المتجر`, "شحن مجاني لكل المحافظات مع أي باقة", "استبدال واسترجاع ١٤ يوم من الاستلام لو مش عاجبتك", facts.warranty, "التوصيل في ٢–٥ أيام عمل"],
    cta: [slots.ctas[0] ?? "اطلبيها دلوقتي", "اطلبيها دلوقتي", "كمّلي طلبك", "أرسلي طلبك", "اطلبي ساعتك", "خلّيها لكي"],
    trust: facts.trust,
    closing: [slots.closing || "الدفع عند الاستلام — بتشوفيها قبل ما تدفعي.", "اطلبي وادفعي لما توصلك.", "شحن مجاني لكل المحافظات والدفع عند الاستلام.", "استبدال خلال ١٤ يوم لو مش عاجبتك.", facts.warranty, "هنكلمك لتأكيد العنوان قبل الشحن."],
  };
}
