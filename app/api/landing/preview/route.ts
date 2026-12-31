// The editor's live preview: the same page the publisher would build, rendered from a stored
// page's own facts and words with a different set of options, and never stored.
import { NextResponse } from "next/server";
import { isValidMetaPixel, isValidTikTokPixel } from "@/lib/store/pixels";
import { liveRows } from "@/lib/api/live-rows";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { normalizeElementStylesOption } from "../../../../lib/landing/element-styles";
import { renderLanding, type RenderOptions } from "../../../../lib/landing/render-options";
import { ORDER_PRESETS } from "../../../../lib/landing/options";
import type { LandingCopy, ProductFacts } from "../../../../lib/landing/product";
import { presetDefaults } from "../../../../lib/landing/activities";
import { applyCopyOverrides, bankFromSlots } from "../../../../lib/landing/copy";
import { settleHeadlineIndex } from "../../../../lib/landing/copy";
import { FIELDS, TYPE_ELEMENTS } from "../../../../lib/landing/schema";
import { productFromRow, type StoreProduct, type StoreProductRow } from "../../../../lib/landing/store-products";
import { rateMap, type ShippingRow } from "../../../../lib/orders/shipping";


/** The id when it is the provider's shape, and nothing at all when it is not. */
function cleanPixel(kind: "meta" | "tiktok", value: string | null): string {
  const id = String(value ?? "").trim();
  return kind === "meta" ? (isValidMetaPixel(id) ? id : "") : isValidTikTokPixel(id) ? id : "";
}

function cleanGa4(value: string | null): string {
  const id = String(value ?? "").trim();
  return /^G-[A-Z0-9]{4,20}$/i.test(id) ? id : "";
}

export const dynamic = "force-dynamic";

// Every colour the editor can set that is not one of the four palette colours handled by name above.
const COLOUR_PARAMS = [
  "stripBg", "stripInk", "headerBg", "headerInk", "footerBg", "footerInk", "btnBg", "btnInk",
  "btnHoverBg", "priceNow", "priceWas", "offBg", "offInk", "ratingInk", "cardBg", "cardBorder",
  "inputBg", "inputInk", "inputBorder", "shadowInk", "demobadgeInk", "trustInk", "faqInk", "stickyBg",
];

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
  // The per-element overrides ride in one parameter as JSON. They are read here, where every other
  // option is read, so the preview shows exactly what a publish would write.
  const elementStyles = params.get("elementStyles");
  // The merchant's own CSS travels the same way: the page's in one parameter, each section's as
  // `css_<key>`. Without this the box in the editor would do nothing until a publish, which is the
  // one place a person cannot check it.
  const customCss = params.get("customCss") ?? "";
  const sectionCss = Object.fromEntries(
    [...params.entries()]
      .filter(([key, value]) => key.startsWith("css_") && value.trim().length > 0)
      .map(([key, value]): [string, string] => [key.slice(4), value]),
  );
  const out: Partial<RenderOptions> = {
    ...(elementStyles ? { elementStyles: normalizeElementStylesOption(elementStyles) } : {}),
    ...(customCss.trim() ? { customCss } : {}),
    ...(Object.keys(sectionCss).length ? { sectionCss } : {}),
    theme: str("theme", "b") as RenderOptions["theme"],
    font: str("font", "cairo") as RenderOptions["font"],
    hero: str("hero", "full") as RenderOptions["hero"],
    gallery: str("gallery", "thumbs") as RenderOptions["gallery"],
    features: str("features", "cards") as RenderOptions["features"],
    proof: (["quote", "split"].includes(params.get("proof") ?? "") ? params.get("proof") : "rating") as RenderOptions["proof"],
    faq: (["twocol", "numbered"].includes(params.get("faq") ?? "") ? params.get("faq") : "accordion") as RenderOptions["faq"],
    cta: str("cta", "sticky") as RenderOptions["cta"],
    footer: str("footer", "wide") as RenderOptions["footer"],
    checkout: str("checkout", "one") as RenderOptions["checkout"],
    buttonSize: str("buttonSize", "lg") as RenderOptions["buttonSize"],
    buttonRadius: str("buttonRadius", "soft") as RenderOptions["buttonRadius"],
    buttonTone: str("buttonTone", "solid") as RenderOptions["buttonTone"],
    policy: str("policy", "accordion") as RenderOptions["policy"],
    palette: str("palette", "navy"),
    // A copy of a section (`offer#2`) is only a section if its settings arrive with it: the editor
    // sends them as JSON in one parameter, and a malformed one is ignored rather than crashing a
    // preview — the page then renders the copy with the page's settings, which is what it looks like.
    order: order ? order.split(",").filter(Boolean) : ORDER_PRESETS.classic!.order,
    instances: (() => {
      const raw = params.get("instances");
      if (!raw) return undefined;
      try {
        const parsed = JSON.parse(raw) as unknown;
        return parsed && typeof parsed === "object" ? (parsed as RenderOptions["instances"]) : undefined;
      } catch {
        return undefined;
      }
    })(),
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
    showBarQty: bool("showBarQty", true),
    askAddress: bool("askAddress", true),
    video: params.get("video") || null,
    videoPoster: params.get("videoPoster") || null,
    galleryVideo: (["first", "off"].includes(params.get("galleryVideo") ?? "") ? params.get("galleryVideo") : "after") as RenderOptions["galleryVideo"],
    upsellName: params.get("upsellName") ?? "",
    upsellPrice: params.get("upsellPrice") ?? "",
    upsellHref: params.get("upsellHref") ?? "",
    upsellProduct: params.get("upsellProduct") ?? "",
    offerLayout: (["card", "save"].includes(params.get("offerLayout") ?? "") ? params.get("offerLayout") : "wide") as RenderOptions["offerLayout"],
    videoLayout: (params.get("videoLayout") === "split" ? "split" : "cinema") as RenderOptions["videoLayout"],
    specsLayout: (params.get("specsLayout") === "cards" ? "cards" : "table") as RenderOptions["specsLayout"],
    trustLayout: (params.get("trustLayout") === "grid" ? "grid" : "strip") as RenderOptions["trustLayout"],
    stripShape: (["slider", "marquee"].includes(params.get("stripShape") ?? "") ? params.get("stripShape") : "static") as RenderOptions["stripShape"],
    boxLayout: (params.get("boxLayout") === "checklist" ? "checklist" : "columns") as RenderOptions["boxLayout"],
    descLayout: (["accordion", "tabs"].includes(params.get("descLayout") ?? "") ? params.get("descLayout") : "stack") as RenderOptions["descLayout"],
    compareColumn: (params.get("compareColumn") === "discount" ? "discount" : "unit") as RenderOptions["compareColumn"],
    showSinglePiece: bool("showSinglePiece", true),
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
    // The preview takes these from the URL, and the renderer drops an id that is not its provider's shape.
    // Cleaning them here too means the id never reaches the page as text at all — a query string is the
    // easiest place to put a script into a page someone else is looking at.
    metaPixelId: cleanPixel("meta", params.get("metaPixelId")),
    tiktokPixelId: cleanPixel("tiktok", params.get("tiktokPixelId")),
    ga4Id: cleanGa4(params.get("ga4Id")),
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
    // The twenty-four colour pickers the editor offers travel the same way as the rest: a picker whose
    // value never reaches the preview is a control that does nothing on the screen she is looking at.
    ...((): Record<string, string> => {
      const out: Record<string, string> = {};
      for (const key of COLOUR_PARAMS) {
        const value = params.get(key);
        if (value !== null) out[key] = value;
      }
      return out;
    })(),
    activity: params.get("activity") ?? "",
    showDemoBadge: bool("showDemoBadge", true),
  };
  // The preset she picked lays its defaults under the values she set herself, and only there: a key the
  // URL does not carry takes the preset's value, a key it carries keeps hers. The publish route does the
  // same with the saved options, so the preview and the page agree on what the preset means. Sending the
  // name alone was a control that did nothing on the screen she was looking at.
  const preset = presetDefaults(out.activity);
  for (const [key, value] of Object.entries(preset)) {
    if (!params.has(key)) (out as Record<string, unknown>)[key] = value;
  }
  // Every plain text setting the schema shows travels as itself. Without this loop a new field (the
  // free text block, the picture, the slider, the HTML block, the categories) reached the editor and
  // never reached the page the merchant was looking at.
  for (const field of FIELDS) {
    if (field.type !== "text" || /^(t_|x_)/.test(field.key)) continue;
    const raw = params.get(field.key);
    if (raw !== null && !(field.key in out)) (out as Record<string, unknown>)[field.key] = raw;
  }

  return out;
}

export async function GET(request: Request) {
  if (!isConfigured) return new Response("not configured", { status: 500 });
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) return new Response("missing id", { status: 400 });
  // A preview is a working copy, not the published shop: it shows the merchant's own page, half-written.
  // The public reader answered any id it was given, so the editor of one account could open the page of
  // another by holding its id. The read now goes through the caller's own session, and the page must
  // belong to a workspace she is a member of — the same rule the editor itself obeys.
  // The session travels in the header only. The editor builds a blob from this response, so a token in
  // the query is not needed — and a token in a query lives on in the history and in the Worker's log.
  const auth = (request.headers.get("authorization") ?? "").replace(/^bearer\s+/i, "").trim();
  const session = auth
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${auth}` } },
      })
    : null;
  if (!session) {
    // A person opening a draft link, not a script: the answer is a sentence in the language the page
    // is written in, with the charset that makes it readable.
    return new Response("سجّل دخول الأول عشان تشوف المسودة.", { status: 401, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  const read = await session.from("landing_pages").select("workspace_id,body").eq("id", id).maybeSingle();
  if (read.error) return new Response(`preview read failed: ${read.error.message}`, { status: 500 });
  const page = read.data as { workspace_id?: string; body?: { html?: string; slots?: LandingCopy; facts?: ProductFacts } } | null;
  const sb = session;
  const body = page?.body;
  // A preview is built from the page's own words and numbers. A row that has neither is not a broken link —
  // it is a page that was never written by the builder (a store page, or an older row), and «source page not
  // found» in English told the merchant nothing about what to do. The sentence names the next step.
  if (!body?.slots) {
    return new Response("الصفحة دي مش متولّدة من المحرر — مفيش نسخة تتفرج عليها. اعمل صفحة لاندنج من المحرر الأول، وبعدها القوالب هتفتح.", {
      // 409, not 404: the page is there, it is the source that is missing. A 404 reads as «the link is
      // wrong», and the merchant goes looking for a link that was never the problem.
      status: 409,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  if (!body?.facts) {
    return new Response("الصفحة دي مالهاش أرقام مسجّلة (السعر والمواصفات) — اكتبها في البراند برين الأول، وبعدها المعاينة تفتح.", {
      status: 409,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  // The shipping table the form will show. The preview is opened by anyone holding the page id, so it
  // is read with the same server-side reader as the page itself — a preview must not disagree with the
  // published page about what delivery costs.
  let shipping: Record<string, number> | undefined;
  if (page?.workspace_id) {
    const rates = await sb.from("shipping_rates").select("governorate,price").eq("workspace_id", page.workspace_id);
    if (!rates.error) shipping = rateMap(rates.data as ShippingRow[] | null);
  }

  // A product the merchant picked from her store is read here, on the server, from the store's own
  // table: the page prints the store's current price, and the link she shares carries one id instead
  // of a copy of the price. A product that left the store comes back inactive, and the block drops.
  const pickedId = (url.searchParams.get("upsellProduct") ?? "").trim();
  let products: StoreProduct[] | undefined;
  if (pickedId && page?.workspace_id) {
    const picked = await liveRows(
      () =>
        sb
          .from("store_products")
          .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
          .eq("workspace_id", page.workspace_id)
          .eq("external_id", pickedId)
          .is("deleted_at", null)
          .maybeSingle(),
      () =>
        sb
          .from("store_products")
          .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
          .eq("workspace_id", page.workspace_id)
          .eq("external_id", pickedId)
          .maybeSingle(),
    );
    if (picked.data) {
      const product = productFromRow(picked.data as StoreProductRow);
      if (product) products = [product];
    }
  }

  // A headline typed into the field wins over the variant slider, the same way the editor settles it:
  // one reading of the rule, on both sides of the preview.
  const params = settleHeadlineIndex(Object.fromEntries(url.searchParams.entries()));
  const slots = applyCopyOverrides(body.slots, params);
  const previewOptions = optionsFromParams(new URLSearchParams(params));
  // The sections that show the store's products read them here, from the store's own table, so the
  // preview prints the same names and prices the published page will.
  const wantsProducts = (previewOptions.order ?? []).some((key) => ["products", "productList", "featured"].includes(String(key).split("#")[0] ?? ""));
  if (wantsProducts && page?.workspace_id) {
    const listed = await liveRows(
      () =>
        sb
          .from("store_products")
          .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
          .eq("workspace_id", page.workspace_id)
          .eq("active", true)
          .is("deleted_at", null)
          .limit(12),
      () =>
        sb
          .from("store_products")
          .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
          .eq("workspace_id", page.workspace_id)
          .eq("active", true)
          .limit(12),
    );
    if (!listed.error) {
      const rows = (listed.data ?? [])
        .map((entry) => productFromRow(entry as StoreProductRow))
        .filter((entry): entry is StoreProduct => Boolean(entry));
      if (rows.length) products = rows;
    }
  }
  const { html, gates } = renderLanding(body.facts, slots, bankFromSlots(slots, body.facts), {
    ...previewOptions,
    shipping,
    products,
    elementStyles: normalizeElementStylesOption((previewOptions as { elementStyles?: unknown }).elementStyles),
  });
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
