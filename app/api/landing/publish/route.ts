// Publishing from the editor: the same words and facts, the options the merchant picked, and the
// gates standing in front of the public link. A page that fails a gate is not published at all.
import { NextResponse } from "next/server";
import { humanError } from "@/lib/ui/error-text";
import { isValidMetaPixel, isValidTikTokPixel } from "@/lib/store/pixels";
import { liveRows } from "@/lib/api/live-rows";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isConfigured } from "../../../../lib/config";
import { RENDER_VERSION } from "../../../../lib/landing/render-version";
import { renderLanding, type RenderOptions } from "../../../../lib/landing/render-options";
import { productFromRow, type StoreProduct, type StoreProductRow } from "../../../../lib/landing/store-products";
import { ORDER_PRESETS, type SectionKey } from "../../../../lib/landing/options";
import { applyActivity } from "../../../../lib/landing/activities";
import type { LandingCopy, ProductFacts } from "../../../../lib/landing/product";
import { applyCopyOverrides, bankFromSlots, settleHeadlineIndex } from "../../../../lib/landing/copy";
import { ALL_THEMES } from "../../../../lib/store/themes";
import { rateMap, type ShippingRow } from "../../../../lib/orders/shipping";
import { requireEditor } from "../../../../lib/api/workspace-guard";
import { slugFor, slugRetry } from "../../../../lib/landing/slug";
import { normalizeElementStylesOption } from "../../../../lib/landing/element-styles";
import { withStoreImages } from "../../../../lib/landing/facts-images";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isConfigured) return NextResponse.json({ ok: false, code: "supabase_not_configured", message: "السيرفر مش متظبط على قاعدة البيانات — النشر مش ممكن دلوقتي، وده مش من عندك." }, { status: 500 });
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ ok: false, code: "not_authenticated", message: "لازم تسجل دخول الأول." }, { status: 401 });

  let body: { sourceId?: string; activity?: string; options?: Partial<RenderOptions> & { activity?: string } };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, code: "bad_body", message: "الطلب وصل مش مقروء — اضغط «انشر» تاني، ولو اتكرر اعملي ريفريش للصفحة." }, { status: 400 });
  }
  const sourceId = String(body.sourceId ?? "").trim();
  if (!sourceId) return NextResponse.json({ ok: false, code: "missing_source", message: "مفيش صفحة محددة تنشر — افتحي الصفحة من قايمة الصفحات واضغطي «انشر» من هناك." }, { status: 400 });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  // النشر بيكتب HTML على متجر — وده مش عضوية. الفحص بعد قراية الصفحة (عشان نعرف المتجر) وقبل أي كتابة.
  const pageRow = await sb.from("landing_pages").select("id,workspace_id").eq("id", sourceId).maybeSingle();
  const pageWorkspace = String((pageRow.data as { workspace_id?: string } | null)?.workspace_id ?? "");
  if (pageWorkspace) {
    const allowed = await requireEditor(request, pageWorkspace);
    if (!allowed.ok) return allowed.response;
  }
  const read = await sb.from("landing_pages").select("id,workspace_id,organization_id,project_id,body").eq("id", sourceId).maybeSingle();
  if (read.error || !read.data) {
    return NextResponse.json(
      {
        ok: false,
        code: "source_not_found",
        // The database's own sentence is for the log. The merchant gets one she can act on, and it says
        // which of the two things happened: a real read failure, or a page that is not hers to publish.
        message: read.error ? humanError(read.error, "قراية الصفحة فشلت — جرّبي تنشري تاني، ولو اتكرر اعملي ريفريش.") : "الصفحة دي مش موجودة أو مش من حقك تنشرها.",
      },
      { status: 404 },
    );
  }
  const row = read.data as {
    id: string;
    workspace_id: string;
    organization_id: string;
    project_id: string;
    body: { slots?: LandingCopy; facts?: ProductFacts; html?: string; options?: Record<string, unknown>; theme?: unknown; themeOverrides?: unknown; slug?: string };
  };
  const sourceSlots = row.body?.slots;
  let facts = row.body?.facts;
  if (!sourceSlots || !facts) {
    // Which of the two things this row is decides what the merchant should do next, and the answer is not
    // the same: a store has its own address and needs no HTML published; a landing draft is missing its
    // copy and has to be finished in the editor first.
    const looksLikeStore = Boolean(row.body?.slug) && !sourceSlots;
    return NextResponse.json(
      {
        ok: false,
        code: "source_incomplete",
        message: looksLikeStore
          ? "الصف ده متجر مش صفحة لاندنج — المتجر بيتعرض على /s/<اللينك> ومش محتاج نشر HTML. لو عايزة صفحة لاندنج، اعمليها من «لاندنج جديدة»."
          : "الصفحة ناقصة الكوبي (العنوان والوصف والزر) — كمّليها في المحرر الأول، وبعدها انشريها.",
      },
      { status: 400 },
    );
  }

  // Publishing from the pages screen sends the id alone: the request carries no settings, and the
  // draft holds what the merchant set in the studio. The publish has to print that, not the
  // renderer's defaults — otherwise the live link wears a different design from the one she built.
  const draftBody = (row.body ?? {}) as Record<string, unknown>;
  const storedOptions = (draftBody.options ?? {}) as Record<string, unknown>;
  // What the page stores is the options it already had, with what this request brought on top. A
  // request that carries a part of the options used to replace them: a tab opened before a field
  // existed, a stale copy in the browser, or a tool calling the API would publish a page without the
  // merchant's pixel, her shipping rules or her contact details — and she would never know, because the
  // page looks finished. A field she wants gone is cleared from the screen that owns it; publishing is
  // not a way to empty the rest.
  const supplied: Record<string, unknown> = {
    ...storedOptions,
    ...((body.options as unknown as Record<string, unknown> | undefined) ?? {}),
    ...(draftBody.theme && !storedOptions.theme ? { theme: draftBody.theme } : {}),
    ...(draftBody.themeOverrides && !storedOptions.themeOverrides ? { themeOverrides: draftBody.themeOverrides } : {}),
  };
  // The theme and its overrides belong on the top of `body`, where the storefront and the editor read
  // them (`app/s/[slug]/page.tsx`, `app/store-pages/page.tsx`). They were written into `options`, and
  // nothing reads a theme from there: every colour, size and weight the merchant changed in the editor
  // was saved, published, and never reached the page.
  const suppliedTheme = typeof supplied.theme === "string" ? supplied.theme.trim() : "";
  const theme = suppliedTheme && Object.prototype.hasOwnProperty.call(ALL_THEMES, suppliedTheme) ? suppliedTheme : null;
  const rawOverrides = supplied.themeOverrides;
  const themeOverrides =
    rawOverrides && typeof rawOverrides === "object" && !Array.isArray(rawOverrides)
      ? (rawOverrides as Record<string, unknown>)
      : null;
  // A theme name nothing can render would leave the page unstyled, so it is dropped rather than passed
  // on — but the list is the catalogue's, not three letters: the real names are `linen-clean` and
  // `bloom-soft`, and a whitelist of three made-up letters threw away every theme a draft carried.
  if ("theme" in supplied) delete supplied.theme;
  if ("themeOverrides" in supplied) delete supplied.themeOverrides;

  // An analytics id is written into the published page between single quotes, inside a `<script>`. The
  // renderer refuses one that is not its provider's shape; refusing it here names the field the merchant
  // has to fix, instead of publishing a page that silently lost the pixel she typed.
  const pixelProblem = (() => {
    const meta = supplied.metaPixelId;
    if (typeof meta === "string" && meta.trim() && !isValidMetaPixel(meta)) return { field: "metaPixelId", value: meta, reason: "15 أو 16 رقم — الأرقام اللي في إعدادات إعلانات ميتا" };
    const tiktok = supplied.tiktokPixelId;
    if (typeof tiktok === "string" && tiktok.trim() && !isValidTikTokPixel(tiktok)) return { field: "tiktokPixelId", value: tiktok, reason: "20 حرف/رقم إنجليزي كبير" };
    const ga4 = supplied.ga4Id;
    if (typeof ga4 === "string" && ga4.trim() && !/^G-[A-Z0-9]{4,20}$/i.test(ga4.trim())) return { field: "ga4Id", value: ga4, reason: "معرّف GA4 زي G-XXXXXXX" };
    return null;
  })();
  if (pixelProblem) {
    return NextResponse.json(
      { ok: false, code: "bad_pixel", message: `${pixelProblem.field}: «${String(pixelProblem.value).slice(0, 40)}» مش مقبول — ${pixelProblem.reason}.`, field: pixelProblem.field, value: pixelProblem.value, reason: pixelProblem.reason },
      { status: 400 },
    );
  }

  // The activity preset supplies defaults; anything the merchant set herself wins over it.
  const asked = body.activity ?? (supplied.activity as string | undefined) ?? "";
  // The same rule the editor and the preview follow: a headline she wrote is the page's headline, so
  // the variant slider cannot hide it.
  const options = settleHeadlineIndex(
    applyActivity(String(asked), { ...supplied }) as unknown as Record<string, unknown>,
  ) as unknown as Partial<RenderOptions>;

  // The shipping table travels into the page at publish time: the published form has to charge what
  // the store charges today, and the page stores its own copy of the numbers it was built with.
  const rates = await sb.from("shipping_rates").select("governorate,price").eq("workspace_id", row.workspace_id);
  if (!rates.error) options.shipping = rateMap(rates.data as ShippingRow[] | null);
  // A picked product is read from the store's own table at publish time, for the same reason the
  // shipping rates are: the page must carry the price the shop charges today, not the price it charged
  // when the merchant last opened the editor. A product that has since left the store drops the block.
  const pickedId = String(options.upsellProduct ?? "").trim();
  if (pickedId) {
    const picked = await liveRows(
      () =>
        sb
          .from("store_products")
          .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
          .eq("workspace_id", row.workspace_id)
          .eq("external_id", pickedId)
          .is("deleted_at", null)
          .maybeSingle(),
      () =>
        sb
          .from("store_products")
          .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
          .eq("workspace_id", row.workspace_id)
          .eq("external_id", pickedId)
          .maybeSingle(),
    );
    const product = picked.data ? productFromRow(picked.data as StoreProductRow) : null;
    if (product) options.products = [product];
  }
  if (!options.order) options.order = ORDER_PRESETS.classic!.order as SectionKey[];
  // The store's own products for the sections that show them: read here, at publish time, so the page
  // prints today's names, prices and links. A store with no products keeps the sections off the page.
  const wantsProducts = (options.order ?? []).some((key) => ["products", "productList", "featured"].includes(String(key).split("#")[0] ?? ""));
  if (wantsProducts) {
    const listed = await liveRows(
      () =>
        sb
          .from("store_products")
          .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
          .eq("workspace_id", row.workspace_id)
          .eq("active", true)
          .is("deleted_at", null)
          .limit(12),
      () =>
        sb
          .from("store_products")
          .select("external_id,name,price,sale_price,displayed_price,currency,image_url,product_url,active")
          .eq("workspace_id", row.workspace_id)
          .eq("active", true)
          .limit(12),
    );
    if (!listed.error) {
      const rows = (listed.data ?? [])
        .map((entry) => productFromRow(entry as StoreProductRow))
        .filter((entry): entry is StoreProduct => Boolean(entry));
      if (rows.length) options.products = rows;
    }
  }
  const slots = applyCopyOverrides(sourceSlots, supplied);
  // A section's own CSS is stored as `css_<section>` beside the page's, because the settings panel is a
  // flat list of fields and a nested object would have no box to type in. The renderer scopes each one.
  const sectionCss = Object.fromEntries(
    Object.entries(supplied)
      .filter(([key, value]) => key.startsWith("css_") && typeof value === "string" && value.trim().length > 0)
      .map(([key, value]): [string, string] => [key.slice(4).trim(), value as string])
      .filter(([section]) => section.length > 0),
  );
  // A brief written on an empty store must not refuse to publish for ever: the pictures come from the
  // store's own products at publish time, the same way the price and the shipping do.
  facts = await withStoreImages(sb as unknown as Parameters<typeof withStoreImages>[0], row.workspace_id, facts);

  // Whether the page may offer a code at all. A count, not rows: the question is «is there one», and a
  // row read answers it by stopping at a thousand and calling the rest missing.
  const liveCoupons = await sb
    .from("coupons")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", row.workspace_id)
    .eq("active", true);
  const hasActiveCoupon = liveCoupons.error ? undefined : (liveCoupons.count ?? 0) > 0;

  const { html, gates } = renderLanding(facts, slots, bankFromSlots(slots, facts), {
    ...options,
    hasActiveCoupon,
    sectionCss: Object.keys(sectionCss).length ? sectionCss : undefined,
    elementStyles: normalizeElementStylesOption((options as { elementStyles?: unknown }).elementStyles),
  });
  const failed = gates.filter((g) => !g.ok);
  if (failed.length) {
    return NextResponse.json(
      {
        ok: false,
        code: "gates_failed",
        gates,
        failed: failed.map((g) => g.gate),
        // The gates are named in the answer, and the sentence names them too: a refusal that lists its
        // reasons only in a field the screen does not read is a dead button with a 422 behind it.
        message: `الصفحة ماتنشرتش — فيها ${failed.length} حاجة ناقصة: ${failed.map((g) => g.note || g.gate).slice(0, 3).join(" · ")}`,
      },
      { status: 422 },
    );
  }

  // The readable link is worked out before the insert, so the page is born with the address the
  // merchant will share. A slug already taken in this workspace gets a number, never a second page
  // on the same address.
  // The product name, not the headline: a headline is a sentence, and a sentence makes a 60-letter
  // address nobody can read out.
  // A page that already has an address keeps it. Publishing builds a new body, it does not rename the
  // shop: every outside link — an ad, a WhatsApp message, an order-tracking link — breaks if the slug
  // moves. A new address is generated only for a page that never had one.
  const existing = String(row.body?.slug ?? "").trim();
  const base = slugFor(String(facts.name || slots.headline || ""), sourceId);
  // The address is unique everywhere, not per shop: `/l/<slug>` carries no workspace, and the unique
  // index is global. A check scoped to this workspace said «free» about a word another shop already
  // held, and the publish then failed on the index with nothing the merchant could act on.
  const free = async (candidate: string): Promise<boolean> => {
    const read = await sb
      .from("landing_pages")
      .select("id")
      .ilike("body->>slug", candidate)
      .neq("id", row.id)
      .limit(1)
      .maybeSingle();
    return !read.data;
  };
  let slug = existing;
  if (!existing) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const candidate = slugRetry(base, attempt, Date.now().toString(36));
      if (await free(candidate)) {
        slug = candidate;
        break;
      }
    }
    // Three taken candidates in a row is a shop whose name is already every other shop's name. Say it
    // rather than publish a page on an address that belongs to someone else.
    if (!slug) {
      return NextResponse.json(
        { ok: false, code: "slug_taken", message: "مقدرناش نلاقي لينك فاضي للصفحة دي — جرّب تاني بعد شوية، أو سمّي المنتج باسم تاني." },
        { status: 409 },
      );
    }
  }

  // A draft that was never published is completed in its own row. Inserting a copy left the draft
  // sitting in the pages screen as «مسودة» with a publish button, so every press made another row and
  // the owner ended up with two or three pages and no idea which link was the live one.
  const wasDraft = !row.body?.html;
  if (wasDraft) {
    const completed = await sb
      .from("landing_pages")
      .update({
        body: { ...draftBody, html, slots, facts, options, slug, render_version: RENDER_VERSION, ...(theme ? { theme } : {}), ...(themeOverrides ? { themeOverrides } : {}) },
        headline: (slots.headline || "").slice(0, 300),
        subheadline: (slots.subhead || "").slice(0, 400),
        campaign_promise: slots.headline,
      })
      .eq("id", row.id)
      // Read back: a refused update answers with no rows and no error, and the answer would say the draft
      // was completed while the page stayed a draft in the pages screen.
      .select("id");
    if (completed.error) {
      console.error("landing/publish: draft completion failed", completed.error.message, { page: row.id });
      // The unique index is global and it has the last word. A clash here is a real address conflict,
      // not a generic failure: the merchant has to pick another address, or wait and press again.
      if (/duplicate key|unique/i.test(completed.error.message)) {
        return NextResponse.json(
          {
            ok: false,
            code: "slug_taken",
            message: `اللينك «${slug}» بقى مستعمل من صفحة تانية — اضغطي «انشر» تاني وهنجيب لينك فاضي.`,
          },
          { status: 409 },
        );
      }
      return NextResponse.json(
        { ok: false, code: "publish_failed", message: "الصفحة ماتنشرتش — جرّب تاني، ولو فضلت المشكلة قوللنا." },
        { status: 400 },
      );
    }
    if (!((completed.data ?? []) as unknown[]).length) {
      return NextResponse.json({ ok: false, code: "publish_failed", message: "الصفحة ماتنشرتش — مش من حقك تعدّل الصفحة دي، فمفيش حاجة اتغيّرت." }, { status: 403 });
    }
    return NextResponse.json({ ok: true, id: row.id, url: `/l/${slug}`, slug, idUrl: `/l/${row.id}`, gates, completed_draft: true });
  }

  // A page that is already published keeps its row. Publishing it again used to insert a second row
  // carrying the same slug, and the unique index on the slug answered `duplicate key` — the merchant
  // pressed «انشر» and got a silent 400 while the page stayed as it was. The link she already shared is
  // the page, so publishing again replaces the HTML inside it and keeps the previous one for undo, the
  // same way `/api/landing/republish` does.
  const previous = (row.body as { html?: string; options?: unknown } | null) ?? {};
  const backup = previous.html ? { html: previous.html, options: previous.options ?? null } : null;
  const republished = await sb
    .from("landing_pages")
    .update({
      campaign_promise: slots.headline,
      headline: (slots.headline || "").slice(0, 300),
      subheadline: (slots.subhead || "").slice(0, 400),
      body: { ...(row.body ?? {}), html, slots, facts, options, slug, render_version: RENDER_VERSION, ...(theme ? { theme } : {}), ...(themeOverrides ? { themeOverrides } : {}), ...(backup ? { backup } : {}) },
    })
    .eq("id", row.id)
    .select("id");
  if (republished.error) {
    // The database's sentence is for the log; the merchant gets a sentence she can act on.
    console.error("landing/publish: republish failed", republished.error.message, { page: row.id });
    if (/duplicate key|unique/i.test(republished.error.message)) {
      return NextResponse.json(
        {
          ok: false,
          code: "slug_taken",
          message: `اللينك «${slug}» مستعمل من صفحة تانية — اللينكات هنا عالمية. غيّري لينك الصفحة من إعداداتها، وبعدها انشري.`,
        },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { ok: false, code: "publish_failed", message: "الصفحة ماتنشرتش — جرّب تاني، ولو فضلت المشكلة قوللنا." },
      { status: 400 },
    );
  }
  if (!((republished.data ?? []) as unknown[]).length) {
    return NextResponse.json({ ok: false, code: "publish_failed", message: "الصفحة ماتنشرتش — مش من حقك تعدّل الصفحة دي." }, { status: 403 });
  }
  return NextResponse.json({ ok: true, id: row.id, url: `/l/${slug}`, slug, idUrl: `/l/${row.id}`, gates, republished: true });
}
