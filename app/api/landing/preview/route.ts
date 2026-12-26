// The editor's live preview: the same page the publisher would build, rendered from a stored
// page's own facts and words with a different set of options, and never stored.
import { NextResponse } from "next/server";
import { isConfigured } from "../../../../lib/config";
import { renderLanding, type RenderOptions } from "../../../../lib/landing/render-options";
import { ORDER_PRESETS, type SectionKey } from "../../../../lib/landing/options";
import type { LandingCopy, ProductFacts } from "../../../../lib/landing/product";
import { applyCopyOverrides } from "../../../../lib/landing/copy";
import { TYPE_ELEMENTS } from "../../../../lib/landing/schema";
import { publicReader } from "../../../../lib/landing/public-reader";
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
    // Per-element typography travels as its own keys, so the preview shows exactly what publish
    // would. The list is the schema's own, so a new element cannot be missing from the preview.
    ...((): Record<string, string | number> => {
      const out: Record<string, string | number> = {};
      for (const element of TYPE_ELEMENTS) {
        const size = num(`${element.key}Size`, NaN);
        if (Number.isFinite(size)) out[`${element.key}Size`] = size;
        const weight = params.get(`${element.key}Weight`);
        if (weight) out[`${element.key}Weight`] = weight;
        const colorKey = element.colorKey ?? `${element.key}Color`;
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
  const sb = publicReader();
  const read = await sb.from("landing_pages").select("workspace_id,body").eq("id", id).maybeSingle();
  const page = read.data as { workspace_id?: string; body?: { html?: string; slots?: LandingCopy; facts?: ProductFacts } } | null;
  const body = page?.body;
  if (!body?.slots || !body?.facts) return new Response("source page not found", { status: 404 });

  // The shipping table the form will show. The preview is opened by anyone holding the page id, so it
  // is read with the same server-side reader as the page itself — a preview must not disagree with the
  // published page about what delivery costs.
  let shipping: Record<string, number> | undefined;
  if (page?.workspace_id) {
    const rates = await sb.from("shipping_rates").select("governorate,price").eq("workspace_id", page.workspace_id);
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
  // A price the store has not confirmed is not a number to build sentences from: a headline that
  // says «بـ بدل» is worse than one that talks about the product. The warranty is optional for the
  // same reason — a page whose product has none used to carry a null in a string[].
  const known = Number.isFinite(facts.price) && facts.price > 0;
  const knownWas = Number.isFinite(facts.wasPrice) && facts.wasPrice > facts.price;
  const off = known && knownWas ? Math.round(((facts.wasPrice - facts.price) / facts.wasPrice) * 100) : 0;
  const price = known ? `${facts.price} ${facts.currency}` : "";
  const was = knownWas ? `${facts.wasPrice} ${facts.currency}` : "";
  const inBox = facts.inBox.join(" · ");
  const warranty = facts.warranty ? [facts.warranty] : [];
  const priced = (withPrice: string, withoutPrice: string): string => (known ? withPrice : withoutPrice);
  return {
    headline: [
      slots.headline,
      priced(`${facts.name} بـ${price} بدل ${was} — والشحن لحد باب البيت`, `${facts.name} — والشحن لحد باب البيت`),
      priced(`${facts.name} بـ${price} جنيه بدل ${was} — الخصم ${off}%`, `${facts.name}: تصميم عصري وبطارية يوم كامل`),
      priced(`${facts.name}: تصميم عصري وبطارية يوم كامل وبـ${price} جنيه`, `${facts.name} بتصميم عصري وبطارية تكفي يومك`),
      priced(`اطلبي ${facts.name} النهاردة بـ${price} بدل ${was} واستلميها في بيتك`, `اطلبي ${facts.name} واستلميها في بيتك`),
      priced(`${facts.name} — ${price} جنيه بدل ${was}، والدفع عند الاستلام`, `${facts.name} — والدفع عند الاستلام`),
    ],
    subhead: [
      slots.subhead,
      "شحن مجاني لكل المحافظات · الدفع عند الاستلام · استبدال خلال ١٤ يوم",
      "بتشوفيها قبل ما تدفعي — الدفع عند الاستلام لكل المحافظات",
      ...warranty,
      inBox ? `في العلبة: ${inBox}` : "التوصيل في ٢–٥ أيام عمل",
      priced(`خصم ${off}% — السعر ${price} جنيه بدل ${was}`, "الدفع عند الاستلام لكل المحافظات"),
    ],
    offer: [
      priced(`قطعة واحدة ${price} · قطعتين أوفر · ٣ قطع أوفر — والدفع عند الاستلام`, "قطعتين أوفر · ٣ قطع أوفر — والدفع عند الاستلام"),
      priced(`السعر ${price} بدل ${was} — خصم ${off}% محسوب من سعر المتجر`, "السعر بيتأكد من المتجر قبل الطلب"),
      "شحن مجاني لكل المحافظات مع أي باقة",
      "استبدال واسترجاع ١٤ يوم من الاستلام لو مش عاجبتك",
      ...warranty,
      "التوصيل في ٢–٥ أيام عمل",
    ],
    cta: [slots.ctas[0] ?? "اطلبيها دلوقتي", "اطلبيها دلوقتي", "كمّلي طلبك", "أرسلي طلبك", "اطلبي ساعتك", "خلّيها لكي"],
    trust: facts.trust,
    closing: [slots.closing || "الدفع عند الاستلام — بتشوفيها قبل ما تدفعي.", "اطلبي وادفعي لما توصلك.", "شحن مجاني لكل المحافظات والدفع عند الاستلام.", "استبدال خلال ١٤ يوم لو مش عاجبتك.", ...warranty, "هنكلمك لتأكيد العنوان قبل الشحن."],
  };
}
