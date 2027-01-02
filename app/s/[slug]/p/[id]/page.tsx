// One product, as its own page: gallery, name, price, the promises, the description when it is this
// product's, and the COD form. A sticky bar on a phone repeats the price and the button, because the
// form is far down the page and a shopper should not have to scroll back to find it.
import { crossedPrice, egp, shownPrice } from "../../../../../lib/store/money";
import type { Money } from "../../../../../lib/store/currency";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasStoreSlug } from "../../../../../lib/store/published";
import { publicReader } from "../../../../../lib/landing/public-reader";
import { displayFor, storePixels } from "../../../pixels";
import { StorePixels } from "../../../../../components/store/pixels";
import { collectionsFor } from "../../../collections";
import { storeBase, storeMeta, storeDescription, storeShare, withBrand } from "../../../metadata";
import { shippingFrom, shippingRules, storePath } from "../../../../../lib/store/slice";
import { liveRates } from "../../../../../lib/orders/shipping";
import { PixelEvent } from "../../../../../components/store/pixel-event";
import { readMenu } from "../../../../../lib/store/menu";
import { applyOverrides, sectionPad, themeById } from "../../../../../lib/store/themes";
import { resolveTheme } from "../../../../../lib/theme/tokens";
import { reviewDateLine, reviewSummary, type ReviewRow } from "../../../../../lib/store/reviews";
import { ReviewForm } from "../../../../../components/store/review-form";
import { ProductGallery } from "../../../../../components/store/product-gallery";
import { altText, normalizeImages } from "../../../../../lib/products/images";
import { availableFor, productJsonLd } from "../../../../../lib/products/structured-data";

import { Eyebrow, StoreFooter, StoreHeader, TrustBadges } from "../../../../../components/store/shell";
import { PriceCard } from "../../../../../components/store/price-card";
import { ProductDetails } from "../../../../../components/store/pdp-details";
import { OrderCountdown } from "../../../../../components/store/order-countdown";
// الدوال من موديول مش كلاينت: السيرفر بيناديها وقت الرندر.
import { cutoffHourFrom } from "../../../../../components/store/order-countdown-data";
import { discountPercent } from "../../../../../components/store/offer-cards";
import { storeFaqs } from "../../../../../lib/store/sections";
import { Shelf } from "../../../../../components/store/shelf";
import { parseVariantColor } from "../../../../../lib/store/variant-color";
import { GOVERNORATES } from "../../../../../lib/orders/governorates";
import BuyForm from "./buy-form";
import AddToCart from "../../../../../components/store/add-to-cart";
import StickyBuy from "../../../../../components/store/sticky-buy";
import { readSlugPage } from "@/lib/store/live-page";
import { enrichCopies } from "../../../../../lib/store/image-copies";
import { qtyLimitsFrom } from "@/lib/store/qty-limits";
import RecentlyViewed from "../../../../../components/store/recently-viewed";
import { isProductId } from "../../../../../lib/store/product-id";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; id: string }> }): Promise<Metadata> {
  const { slug, id } = await params;
  // اللينك اللي معرّفه مش uuid مش منتج: القرار قبل أي قراءة، وإلا القاعدة بترجع خطأ والخطأ بيترسم
  // صفحة بحالة 200 بدل 404.
  if (!isProductId(id)) notFound();
  const meta = await storeMeta(slug);
  // The product is read through the page's own workspace, not by its id alone. A product id from another
  // shop is not this shop's product, and the page body below already filters that way — the metadata did
  // not, so any slug could print the name and the picture of a product from a workspace that was never
  // published, in the tab title, the description and the share image.
  const page = await readSlugPage<{ workspace_id?: string }>(publicReader() as never, slug, "workspace_id");
  const workspaceId = (page?.workspace_id ?? "").trim();
  const read = workspaceId
    ? await publicReader()
        .from("store_products")
        .select("name,image_url").is("deleted_at", null)
        .eq("id", id)
        .eq("workspace_id", workspaceId)
        .eq("active", true)
        .maybeSingle()
    : { data: null as { name?: string; image_url?: string | null } | null };
  const row = read.data as { name?: string; image_url?: string | null } | null;
  // منتج مش موجود = 404 قبل ما الجسم يبدأ يتمرر. `notFound()` من جسم الصفحة بيرجّع 200 على الـruntime
  // ده (مقيس على الجذر)، فالقرار هنا.
  if (!row) notFound();
  const name = (row?.name || "").trim();
  const share = storeShare(meta, `${slug}/p/${id}`, row?.image_url ?? null);
  // `product` نوع صحيح في Open Graph ومش في تعريف Next لـ`Metadata`. تمريره في `openGraph.type` (ولو
  // بتحويل نوع) بيخلّي Next يرفض كائن الـmetadata كله: الصفحة كانت بتطلع **بلا `title` وبلا أي وسم
  // مشاركة** — مقاس على الحي. فالنوع بيتشال من هنا، والوسم بيتكتب في الصفحة نفسها (تحت)، وReact
  // بيرفعه للـ`head`. النتيجة: وسوم مشاركة سليمة + `og:type=product` واحد.
  // `type` مش في تعريف Next، فبيتشال من الكائن **قبل** ما Next يقراه — مش بتحويل نوع.
  const shareOpenGraph: Record<string, unknown> = { ...(share.openGraph ?? {}) };
  delete shareOpenGraph.type;
  return {
    title: withBrand(name || null, meta.brand),
    description: storeDescription(meta, name || null),
    ...share,
    openGraph: { ...shareOpenGraph, title: withBrand(name || null, meta.brand) },
  };
}

// What the customer is told about delivery. Zero everywhere is «شحن مجاني» — saying «يبدأ من 0 ج.م»
// for a store that charges nothing reads like a price that was forgotten. A real price keeps the
// «يبدأ من» because it depends on the governorate.
function shippingLine(shipping: number | null, currency: string | Money): string {
  if (shipping === null) return "الشحن بيتحدد حسب المحافظة";
  if (shipping === 0) return "شحن مجاني";
  return `الشحن من ${egp(shipping, currency)}`;
}

type Facts = { name?: string; brandName?: string; price?: number; wasPrice?: number; images?: string[]; specs?: Array<{ label: string; value: string }>; inBox?: string[] };

// المسار العام مابيقراش `searchParams`: أي باراميتر بيحوّل الصفحة dynamic، وصفحة المنتج هي اللي
// الزائر بيوقف عليها. المعاينة بثيم تاني على `/s/<slug>/p/<id>/preview?theme=`.
export default async function ProductPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  return <ProductView slug={slug} id={id} themeOverride={null} />;
}

export async function ProductView({ slug, id, themeOverride }: { slug: string; id: string; themeOverride: string | null }) {
  // `themeOverride` renders this product in another look without writing anything, the same way the
  // store's own preview does. Without it a merchant comparing themes would see the product page ignore
  // her choice and conclude the theme does not reach it.
  const previewTheme = themeOverride;
  if (!isProductId(id)) return notFound();
  const sb = publicReader();
  // الصفحة المؤرشفة مش متجر: نفس القراية المشتركة، وإلا المنتج يفضل شغّال بعد أرشفة متجره.
  const page = await readSlugPage<{ id: string; workspace_id: string; headline: string | null; body?: unknown }>(sb as never, slug, "id,workspace_id,headline,body");
  const store = page as {
    id: string;
    workspace_id: string;
    headline: string | null;
    body?: { theme?: string; themeOverrides?: Record<string, string | number>; facts?: Facts; options?: { shipping?: Record<string, number>; shippingRules?: unknown; contact?: { phone?: string; whatsapp?: string }; menu?: unknown; warranty?: string; returnsDays?: number; minQty?: number; maxQty?: number } };
  } | null;
  if (!store) return notFound();
  // العملة اللي الصفحة بتعرض بيها + قايمة التبديل: من الإعداد اللي فوق + كوكي الزائر.
  const pricing = await displayFor(store.body?.options);
  const shopMoney = pricing.money;
  // A product in a shop that is not published is not for sale yet, whatever its own `active` says.
  // The same rule the home page and every other storefront page use: no finished HTML, no page.
  if (!hasStoreSlug(store.body)) return notFound();

  // النسختين في القراية الواسعة بس: قاعدة لسه ماعندهاش العمود بترجع للقراية البسيطة بدل ما الصفحة تقع.
  const PRODUCT_COLUMNS = "id,name,price,sale_price,displayed_price,currency,image_url,image_alt,collection,description,images,stock,active";
  const readProduct = (columns: string) =>
    sb.from("store_products").select(columns).is("deleted_at", null).eq("id", id).eq("workspace_id", store.workspace_id);
  // الموقوف بيتقرا زي الشغّال، والفرق في الرد: شاشة المنتجات بتوعد إن «موقوف» بيخلي صفحته تقول
  // **إنه مش متاح**، مش 404. الـ404 بتخلي الزائر يفتكر إن اللينك غلط أو المنتج اتمسح.
  // تلات درجات: النسخ الصغيرة + وصف الصورة، وبعدها بلا النسخ، وبعدها **بلا `image_alt`** — عمود
  // الميجريشن `0441` ممكن يكون لسه ماتطبقش، وقراية عمود مش موجود بترجّع خطأ فالصفحة تطلع فاضية.
  // الصفحة تفضل تبيع بالعمود الغايب مش تختفي.
  const LEGACY_COLUMNS = "id,name,price,sale_price,displayed_price,currency,image_url,collection,description,images,stock,active";
  const wideProduct = await readProduct(`${PRODUCT_COLUMNS},image_800_url,image_390_url`).maybeSingle();
  const narrowProduct = wideProduct.error ? await readProduct(PRODUCT_COLUMNS).maybeSingle() : wideProduct;
  const product = narrowProduct.error ? await readProduct(LEGACY_COLUMNS).maybeSingle() : narrowProduct;
  const row = product.data as {
    id: string;
    name: string;
    price: number | null;
    sale_price: number | null;
    displayed_price: number | null;
    currency: string | null;
    image_url: string | null;
    /** نسخ أصغر من الرفع (٨٠٠ · ٣٩٠) — `null` يعني مفيش نسخة والـsrcset بيسقط على الأصل. */
    image_800_url?: string | null;
    image_390_url?: string | null;
    collection: string | null;
    // The merchant's own words and gallery, written from the products screen. Null and empty are the
    // normal case for a product that came from a page generator.
    description: string | null;
    image_alt?: string | null;
    images: unknown;
    // What the shop has counted. Null means it does not count stock for this product.
    stock: number | null;
    active?: boolean | null;
  } | null;
  // فشل قراءة مش «المنتج مش موجود»: المنتج شغّال في المتجر، وغلطة شبكة كانت بتخلي صفحته 404 —
  // اللينك اللي التاجر ناشره يتقفل. بنقول إننا مش قادرين نقرا، مش إن الحاجة مش موجودة.
  if (product.error) {
    return (
      <div dir="rtl" lang="ar" style={{ minHeight: "60vh", display: "grid", placeItems: "center", padding: 24, textAlign: "center", fontFamily: "system-ui, sans-serif" }}>
        <div role="alert" data-product-read-failed style={{ maxWidth: 420, display: "grid", gap: 10 }}>
          <strong style={{ fontSize: 18 }}>مش قادرين نفتح الصفحة دلوقتي</strong>
          <span style={{ fontSize: 14, lineHeight: 1.9, color: "#555" }}>جرّب تحديث الصفحة بعد شوية — المنتج نفسه زي ما هو.</span>
        </div>
      </div>
    );
  }
  if (!row) return notFound();

  // The options this product is sold in. Only the live ones: a variant switched off is one the shop
  // stopped selling, and showing it greyed out would be a button that never works.
  const variantRead = await sb
    .from("store_variants")
    .select("id,label,price,stock,position,color")
    .eq("product_id", row.id)
    .eq("active", true)
    .order("position")
    .order("created_at");
  const variants = ((variantRead.data ?? []) as Array<{ id: string; label: string; price: number | null; stock: number | null; color: string | null }>).map((variant) => ({
    id: variant.id,
    label: variant.label,
    price: variant.price === null ? null : Number(variant.price),
    stock: variant.stock,
    // اللون اللي التاجر كتبه بس — واللي مش هيكس بيتعامل كأنه مش مكتوب، مش كلون مخترع.
    color: parseVariantColor(variant.color),
  }));
  // Only what the shop published, and only for this product. A review is written by the review route
  // after it matched a delivered order; nothing here reads a rating that has no order behind it.
  const reviewRead = await sb
    .from("store_reviews")
    .select("id,rating,body,customer_name,created_at")
    .eq("product_id", row.id)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(50);
  const reviews = ((reviewRead.data ?? []) as ReviewRow[]);
  const reviewStats = reviewSummary(reviews);
  // «منتجات ذات صلة» اتشالت: المرجع ماعندهوش الصف ده، والطلب كان نسخة 1:1. الاستعلام نفسه اتشال معاها
  // — صف مش بيتعرض مش لازم يتقرا من الداتا في كل فتحة صفحة.
  const facts = store.body?.facts ?? {};
  // The delivery prices the shop charges today. The body only carries a copy taken at publish time.
  const rates = await liveRates(publicReader(), store.workspace_id, store.body?.options?.shipping ?? null);
  // عملة الفلوس: كود المتجر/المنتج — البيكسل وبيانات جوجل بيقولوا اللي بيتدفع فعلاً (جنيه).
  const baseCurrency = row.currency ?? "EGP";
  // عملة العرض: اللي الزائر اختارها بسعر الصرف اللي التاجر كتبه. الأرقام اللي على الشاشة بتتحوّل بيها.
  const currency = shopMoney;  // سطر واحد بدل حاسبة: لو كل المحافظات بنفس السعر، الرقم بيتقال؛ ولو مختلفة، السطر بيقول إنه بيتحدد
  // بالمحافظة اللي في الفورم (والفورم هو اللي بيحسبه بالظبط من السيرفر).
  const rateValues = Object.values(rates ?? {}).filter((value): value is number => typeof value === "number");
  // «لكل المحافظات» وعد، مش ملاحظة: لو الجدول فيه القاهرة والجيزة بس بنفس السعر، كل الأسعار متساوية
  // والجملة كانت بتوعد البلد كله بسعر محافظتين. الوعد بيتقال بس لما كل محافظات الفورم لها سعر.
  const ratedAll = rateValues.length >= GOVERNORATES.length;
  const oneRate = ratedAll && rateValues.every((value) => value === rateValues[0]) ? rateValues[0] : null;
  const shippingLineText = rateValues.length === 0
    ? "الشحن بيتحدد من إعدادات المتجر — والفورم هيقولك الرقم قبل ما تأكد."
    : oneRate !== null
      ? `الشحن ${egp(oneRate, currency)} لكل المحافظات — والإجمالي بيظهر في الفورم قبل التأكيد.`
      : "الشحن بيتحدد على المحافظة — اختار محافظتك في الفورم والإجمالي بيظهر قبل التأكيد.";

  // The shop's own numbers: it sells at the displayed price and crosses out the list price. Reading only
  // the list price put 1,300 on a product the shop sells for 699.
  const price = shownPrice(row);
  const rowWas = crossedPrice(row);
  // The struck-through price is this product's own, and only when the page's facts are about the same
  // product at the same price. A comparison price from another product would be a lie with a line
  // through it.
  const sameProduct = price !== null && facts.price !== undefined && Math.round(facts.price) === Math.round(price);
  // The row's own crossed-out price wins; the page's facts only speak when they are about this product.
  const wasPrice = rowWas ?? (sameProduct && facts.wasPrice && facts.wasPrice > price ? facts.wasPrice : null);
  const gallery = sameProduct && Array.isArray(facts.images) ? facts.images.filter(Boolean).slice(0, 5) : [];
  // السعر «من» بياخد أقل سعر معروف بس. اللي كان هنا بيسقط المجهول على صفر (سعر المقاس، وبعده سعر
  // المنتج، وبعده صفر)، فمنتج بلا سعر ولا في أي مقاس كان بيقول للزاير «من 0 ج.م» —
  // إعلان مجاني مش موجود. المجهول بيوصل مجهول، والشريط بيقول إن السعر مش مسجّل.
  const knownPrices = variants
    .map((variant) => variant.price ?? price)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
  const fromPrice = knownPrices.length ? Math.min(...knownPrices) : price;
  // The merchant's own gallery comes first: she wrote it for this product, and a page's images are only
  // ever about the product the page was written for.
  // معرض التاجر: الشكل الجديد `{url, alt, decorative}` والقديم نص — نفس القارئ. الوصف بيمشي مع الصورة،
  // والزخرفية بتوصل `alt=""` عن قصد مش بالسهو.
  const own = normalizeImages(row.images);
  const shots = [
    ...(row.image_url ? [{ url: row.image_url, alt: "", decorative: false }] : []),
    ...own,
    ...gallery.map((url) => ({ url, alt: "", decorative: false })),
  ]
    .filter((shot, index, all) => all.findIndex((other) => other.url === shot.url) === index)
    .slice(0, 5);
  // الصورة الأساسية: وصف التاجر، وإلا اسم المنتج — الاسم بيتحسب هنا مش بيتخزن في القاعدة.
  const alts = shots.map((shot) => (shot.url === row.image_url ? row.image_alt || row.name : altText(shot)));
  const images = shots.map((shot) => shot.url);
  const description = (row.description ?? "").trim();
  const brand = (store.body?.facts as { brandName?: string } | undefined)?.brandName?.trim() || "المتجر";
  const theme = applyOverrides(themeById(previewTheme ?? store.body?.theme), store.body?.themeOverrides);
  // The product page paints from the same resolved variables as the home page: a shopper who follows a
  // card into a product must not land in another palette.
  const resolved = resolveTheme(theme as unknown as Parameters<typeof resolveTheme>[0], store.body?.themeOverrides ?? null);
  const shipping = shippingFrom(rates);
  // الرقم اللي الكارت بيعرضه: سعر المنتج، أو أرخص خيار لما المنتج بيتباع في خيارات.
  const shownNow = price === null
    ? null
    : variants.length
      ? Math.min(...variants.map((variant) => variant.price ?? price))
      : price;
  // ساعة القطع اللي التاجر كتبها — مفيش رقم = مفيش عدّاد. المفتاح ده مش في نوع `options` بعد، فبيتقري
  // كـ`unknown` ويتفحص في `cutoffHourFrom`، بدل ما نوسّع النوع في كوميت تاني.
  const optionsBag = store.body?.options as unknown as Record<string, unknown> | undefined;
  const cutoffHour = cutoffHourFrom(optionsBag?.["cutoffHour"]);
  // «محتاج معاه حاجة؟»: منتجات تانية من نفس المجموعة اللي المنتج ده فيها. مفيش مجموعة = مفيش صف،
  // ومفيش «مقترحات» من عندنا. نفس القراية اللي الرئيسية بتعملها، بنفس شروط النشر.
  const sameGroup = (row.collection ?? "").trim();
  type CrossRow = { id: string; name: string; price: number | null; sale_price?: number | null; displayed_price?: number | null; currency: string | null; image_url: string | null; image_390_url?: string | null; image_800_url?: string | null; collection?: string | null; created_at?: string | null };
  const crossRead = sameGroup
    ? await publicReader()
        .from("store_products")
        .select("id,name,price,sale_price,displayed_price,currency,image_url,collection,created_at")
        .eq("workspace_id", store.workspace_id)
        .eq("active", true)
        .eq("collection", sameGroup)
        .neq("id", row.id)
        .limit(8)
    : null;
  const crossCopies = await enrichCopies(sb, ((crossRead?.data ?? []) as CrossRow[]).filter((item) => Boolean(item?.id)));
  const crossSell: CrossRow[] = crossCopies.rows;
  // The merchant's own returns window, or nothing at all. Read once here so the badge and the accordion
  // cannot disagree about it.
  const returnsDaysRaw = store.body?.options?.returnsDays ?? null;
  const returnsDays = typeof returnsDaysRaw === "number" && Number.isFinite(returnsDaysRaw) && returnsDaysRaw > 0 ? Math.round(returnsDaysRaw) : null;
  // The same rule the order route applies, drawn from the page so the form cannot offer what the shop
  // will refuse. One source, two places it is read.
  const qtyLimits = qtyLimitsFrom(store.body?.options);
  // The two rules the merchant sets once: when delivery becomes free, and what the courier's cash
  // costs. They belong here, because a shopper decides on this page and not at the last step.
  const rules = shippingRules(store.body?.options?.shippingRules);

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = Boolean(store.body?.options?.contact?.phone?.trim() || store.body?.options?.contact?.whatsapp?.trim());
  // The number the merchant published for her shop; no number, no button.
  const whatsapp = store.body?.options?.contact?.whatsapp ?? null;

  // المنتج موجود بس موقوف: صفحة، مش 404. الكلام اللي شاشة المنتجات بيوعد بيه.
  if (row.active === false) {
    return (
      <div className="st-page" dir="rtl" lang="ar" style={{ ...resolved.vars, background: resolved.theme.paper, color: resolved.theme.ink, fontFamily: resolved.theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" } as unknown as React.CSSProperties}>
        <main style={{ flex: 1, display: "grid", placeItems: "center", padding: 24 }}>
          <div style={{ maxWidth: 460, textAlign: "center", display: "grid", gap: 10 }}>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>المنتج مش متاح حاليًا</h1>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.8, color: resolved.theme.muted }}>
              «{row.name}» مش معروض للبيع دلوقتي. لو كنت لسه شايفه في إعلان أو لينك قديم، جرّب تشوف باقي المنتجات.
            </p>
            <a href={`/s/${slug}`} style={{ justifySelf: "center", marginTop: 6, padding: "11px 18px", borderRadius: resolved.theme.radius, background: resolved.theme.accent, color: resolved.theme.accentInk, textDecoration: "none", fontWeight: 700, fontSize: 14 }}>
              رجوع للمتجر
            </a>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="st-page" dir="rtl" lang="ar" style={{ ...resolved.vars, background: resolved.theme.paper, color: resolved.theme.ink, fontFamily: resolved.theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" } as unknown as React.CSSProperties}>
      {/* Next's Metadata مابيعرفش `product`، وتمريره بيكسر كل وسوم المشاركة — فالوسم بيتكتب هنا،
          وReact بيرفعه للـ`head`. صفحة منتج مش صفحة موقع. */}
      <meta property="og:type" content="product" />
      <style>{`@media (max-width: 640px){.store-sticky{display:flex !important}}`}</style>
      <StoreHeader menu={readMenu(store.body?.options?.menu)} slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={await collectionsFor(store.workspace_id)} whatsapp={whatsapp} returnsDays={store.body?.options?.returnsDays ?? null} currencies={pricing.choices} currency={shopMoney} />
      {/* What the shopper is looking at, sent once per product page. */}
      <PixelEvent event="ViewContent" data={{ content_ids: [row.id], content_name: row.name, content_type: "product", value: price ?? 0, currency: baseCurrency }} />
      <StorePixels pixels={await storePixels(slug)} />
      <script
        type="application/ld+json"
        // What a search engine reads has to be the same facts a person reads: the price the page
        // shows, the stock the shop counts, and a rating only when real reviews are behind it. A
        // rating with no reviews is the machine-readable version of an invented review.
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(
            productJsonLd({
              name: row.name,
              url: `${storeBase()}/s/${slug}/p/${row.id}`,
              images,
              brand,
              price,
              currency: baseCurrency.replace("ج.م", "EGP"),
              // التوفر من نفس الكمية اللي الشارة والصفحة بتقول عليها — مش من رقم تاني.
              available: availableFor(row.stock, variants),
              description,
              rating: { average: reviewStats.average, count: reviewStats.count },
            }),
          ).replace(/</g, "\\u003c"),
        }}
      />

      <main style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        <nav style={{ padding: "14px 0", fontSize: 12, color: theme.muted }}>
          <Link href={storePath(slug)} style={{ color: theme.muted, textDecoration: "none", fontWeight: 700 }}>المتجر</Link>
          <span> / </span>
          <span>{row.name}</span>
        </nav>

        <section style={{ display: "grid", gap: 28, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", padding: `0 0 ${sectionPad(true)}`, alignItems: "start" }}>
          <div style={{ position: "sticky", top: 84, alignSelf: "start" }}>
            {/* المصغّرات كانت `li` ثابتة والصورة الكبيرة مش بتتكبّر: المعرض بقى مكوّن بيتفاعل (ضغط ·
                سوايب · lightbox) وأول صورة بترسم على السيرفر زي ما كانت. */}
            <ProductGallery images={images} alts={alts} name={row.name} theme={theme} src390={row.image_390_url ?? null} src800={row.image_800_url ?? null} />
          </div>

          {/* بوكس الشراء: حدود كحلية رقيقة (لون الخط) وradius 20 وظل خفيف — زي المرجع. */}
          <div style={{ border: `1px solid ${theme.line}`, borderRadius: 20, padding: "clamp(16px, 2vw, 24px)", background: theme.card, boxShadow: "0 10px 30px rgba(30,42,90,.06)" }}>
            <Eyebrow theme={theme}>{brand}</Eyebrow>
            {/* The product name can be English inside an Arabic page: `data-bidi="auto"` lets the line take
                its direction from its own first strong character instead of flipping the punctuation. */}
            <h1 data-bidi="auto" className="st-display" style={{ fontSize: `clamp(26px, 5vw, ${theme.h2.size + 8}px)`, lineHeight: 1.35, fontWeight: 700, margin: "8px 0 0" }}>{row.name}</h1>
            {/* كارت السعر الغامق: الرقم أول حاجة العين بتقع عليها بعد الاسم، والسعر القديم مشطوب
                جانبُه، وشارة الخصم محسوبة من الرقمين. منتج في خيارات بيعرض أرخص خيار («من»)، والخيار
                نفسه بيلوّن سعره في الكارت لما يتختار — الرقم على الشاشة هو الرقم اللي هيتحسب. */}
            {/* الكارت سعر وخصم بس، زي المرجع: سطر الشحن مابيتكررش هنا لأن نقط البيع تحت الكارت بتقوله. */}
            <PriceCard
              price={shownNow}
              wasPrice={wasPrice}
              currency={currency}
              percent={discountPercent(wasPrice, shownNow)}
              theme={theme}
            />
            {(() => {
              const counted = variants.filter((variant) => variant.stock !== null);
              if (!counted.length) return null;
              const left = counted.reduce((sum, variant) => sum + (variant.stock ?? 0), 0);
              if (left <= 0) return <p style={{ margin: "6px 0 0", fontSize: 13, fontWeight: 700, color: theme.muted }}>خلص من المخزن</p>;
              if (left > 5) return null;
              // The sum is across options, and the order checks one option at a time: the line says
              // so rather than reading as the stock of whichever option the shopper is about to pick.
              return (
                <p style={{ margin: "6px 0 0", fontSize: 13, fontWeight: 700, color: theme.ink }}>
                  {counted.length > 1 ? `فاضل ${left} بس في كل الخيارات` : `فاضل ${left} بس`}
                </p>
              );
            })()}
            {shipping !== null ? (
              <p style={{ margin: "6px 0 0", fontSize: 13, color: theme.muted }}>
                {shippingLine(shipping, currency)} · الدفع عند الاستلام
              </p>
            ) : null}
            {rules.freeOver || rules.codFee ? (
              <p style={{ margin: "4px 0 0", fontSize: 13, color: theme.muted, lineHeight: 1.8 }}>
                {[
                  rules.freeOver ? `شحن مجاني فوق ${egp(rules.freeOver, currency)}` : null,
                  rules.codFee ? `رسوم التحصيل ${egp(rules.codFee, currency)}` : null,
                ].filter(Boolean).join(" · ")}
              </p>
            ) : null}
            <TrustBadges theme={theme} warranty={store.body?.options?.warranty ?? null} returnsDays={store.body?.options?.returnsDays ?? null} />

            <div id="order" style={{ marginTop: 22 }}>
              {/* A product sold only in options has no price of its own, and the button was tied to that
                  price — so the page told the shopper to add it to the cart without giving her anything to
                  press. The button is rendered whenever the product can be bought at all; the option she
                  picks carries the price. */}
              {price !== null || variants.some((variant) => variant.price !== null) ? (
                <AddToCart slug={slug} productId={row.id} theme={theme} variants={variants} basePrice={price} stock={row.stock} minQty={qtyLimits.min} maxQty={qtyLimits.max} currency={currency} />
              ) : null}
              {variants.length ? (
                <p style={{ margin: "10px 0 0", fontSize: 13, color: theme.muted, lineHeight: theme.body.line }}>
                  المنتج ده ليه {variants.length} خيار — اختار الخيار، ضيفه للسلة، وكمّل الدفع عند الاستلام من السلة.
                </p>
              ) : null}
              {/* The COD form is the way to buy without a cart, so it has to be on every product —
                  including the ones sold in sizes. It asks which option, and the order carries it. */}
              <OrderCountdown theme={theme} cutoffHour={cutoffHour} />
              {/* شريط الوعود اتشال من هنا: نفس الشرائح التلاتة (الدفع عند الاستلام · الشحن · الاسترجاع)
                  كانت بتترسم مرتين على نفس الصفحة — مرة فوق بالسطر ومرة تحت الزرار — والعميل بيقراها مرتين. */}
              {/* حاسبة الشحن كانت select تاني للمحافظة فوق الفورم اللي فيه select للمحافظة — قرارين لنفس
                  الحاجة في اللحظة اللي العميل المفروض يكتب فيها ويأكد. بقت سطر واحد بيقول الحقيقة:
                  سعر واحد لكل المحافظات → السعر، وأسعار مختلفة → إنه بيتحدد بالمحافظة اللي في الفورم. */}
              <p style={{ margin: "14px 0 0", fontSize: 13, color: theme.muted }} data-shipping-line>
                {shippingLineText}
              </p>
              <BuyForm
                slug={slug}
                productId={row.id}
                productName={row.name}
                price={price}
                currency={currency}
                governorates={GOVERNORATES}
                rates={rates}
                shippingFrom={shipping}
                variants={variants}
                stock={row.stock}
                minQty={qtyLimits.min}
                maxQty={qtyLimits.max}
                theme={theme}
              />
            </div>


            {/* أربع أسئلة تحت الزرار، زي المرجع: تفاصيل · الشحن والاسترجاع · المواصفات · أسئلة.
                كل واحدة بتتقري من داتا المتجر، واللي ملهاش محتوى مابيتفتحش. */}
            <ProductDetails
              theme={theme}
              description={description ? description.split(/\n{2,}/).filter((block) => block.trim()).map((block) => block.trim()) : []}
              shippingLines={[
                shipping !== null
                  ? shippingLine(shipping, currency) + ". السعر النهائي بيبان في السلة قبل ما تأكد."
                  : "الشحن بيتحدد بالمحافظة، وبيبان في السلة قبل ما تأكد الأوردر.",
                ...(rules.freeOver ? [`شحن مجاني فوق ${egp(rules.freeOver, currency)}.`] : []),
                "بنكلّمك على الرقم اللي سيبته قبل الشحن، ونتفق على ميعاد التوصيل في المكالمة.",
                returnsDays
                  ? `الاستبدال أو الاسترجاع خلال ${returnsDays} يوم من الاستلام، بشرط إن المنتج مستعملش وعلبته سليمة.`
                  : "الاستبدال أو الاسترجاع بنتفق عليه معاك قبل ما تبعته — كلّمنا برقم الأوردر.",
                <Link key="returns-policy" href={storePath(slug, "policies/returns")} style={{ color: theme.ink, fontWeight: 700, textDecoration: "underline" }}>اقرأ السياسة كاملة</Link>,
              ]}
              specs={sameProduct && Array.isArray(facts.specs) ? facts.specs : []}
              faqs={storeFaqs({ slug, productCount: 1, shipping: rates, offer: null })}
            />
          </div>
        </section>



        {crossSell.length ? (
          <Shelf currency={shopMoney} title="محتاج معاه حاجة؟" items={crossSell} slug={slug} theme={theme} snap ratio="1 / 1" />
        ) : null}

        <section style={{ padding: `0 0 ${sectionPad(true)}` }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", justifyContent: "space-between" }}>
            <h2 style={{ margin: 0, fontSize: `clamp(18px, 3vw, ${theme.h2.size}px)`, fontWeight: 700 }}>تقييمات المشترين</h2>
            {reviewStats.average !== null ? (
              <span style={{ fontSize: 13, color: theme.muted }}>
                <strong style={{ color: theme.ink, fontSize: 15 }}>{`${reviewStats.average} من 5`}</strong>
                {` · ${reviewStats.count} تقييم`}
              </span>
            ) : null}
          </div>

          <p style={{ margin: "8px 0 0", fontSize: 12, color: theme.muted, lineHeight: 1.8 }}>
            كل تقييم هنا من عميل استلم المنتج فعلًا — مفيش تقييم من غير أوردر متسلّم.
          </p>

          {reviewStats.average === null ? (
            // بلوك فاضي بعرض الحاوية: السطر بيتقري كسطر واحد، ومابيسيبش نص عرض فاضي جنبه.
            <p style={{ margin: "14px 0 0", width: "100%", display: "block", boxSizing: "border-box", border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "14px 16px", fontSize: 14, color: theme.muted, lineHeight: 1.8 }}>
              لسه مفيش تقييمات — التقييمات بتظهر هنا بعد ما أول عميل يستلم ويقيّم.
            </p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: "16px 0 0", display: "grid", gap: 10 }}>
              {reviews.map((review) => (
                <li key={review.id} style={{ border: `1px solid ${theme.line}`, borderRadius: theme.radius, background: theme.card, padding: 14 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
                    <strong style={{ fontSize: 13 }}>{review.customer_name}</strong>
                    <span style={{ fontSize: 12, color: theme.muted }}>{reviewDateLine(review.created_at)}</span>
                  </div>
                  <div style={{ margin: "6px 0 0", fontSize: 13, color: theme.accent, letterSpacing: 2 }} aria-label={`${review.rating} من 5`}>
                    {"★".repeat(review.rating)}
                    <span style={{ color: theme.line }}>{"★".repeat(5 - review.rating)}</span>
                  </div>
                  {review.body ? <p style={{ margin: "8px 0 0", fontSize: 13, lineHeight: theme.body.line, color: theme.ink }}>{review.body}</p> : null}
                </li>
              ))}
            </ul>
          )}

          {/* فاصل قبل «شوفت قبل كده»: 48px ومسافة وخط رفيع — عشان العين ما تقراش كارت «شوفت قبل كده»
              كأنه جزء من التقييمات. */}
          <div style={{ marginTop: 48, paddingTop: 24, borderTop: `1px solid ${theme.line}` }}>
            {/* The visitor's own history, not the shop's: nothing here is sent anywhere. */}
            <RecentlyViewed
              slug={slug}
              money={currency}
              current={{ id: row.id, name: row.name, price: row.displayed_price ?? price, currency, image: row.image_url, image390: row.image_390_url ?? null, image800: row.image_800_url ?? null }}
              accent={theme.accent}
              ink={theme.ink}
              muted={theme.muted}
            />


            <ReviewForm slug={slug} productId={row.id} theme={theme} />
          </div>
        </section>
      </main>

      {/* The phone bar: the price and the way to buy, always within reach. */}
      <StickyBuy
        theme={theme}
        price={price}
        currency={currency}
        fromPrice={fromPrice}
        hasVariants={variants.length > 0}
      />

      <div style={{ height: 72 }} />
      <StoreFooter menu={readMenu(store.body?.options?.menu)} slug={slug} brand={brand} theme={theme} hasContact={contactReady} whatsapp={whatsapp} returnsDays={store.body?.options?.returnsDays ?? null} currency={shopMoney} />
    </div>
  );
}
