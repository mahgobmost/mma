// One product, as its own page: gallery, name, price, the promises, the description when it is this
// product's, and the COD form. A sticky bar on a phone repeats the price and the button, because the
// form is far down the page and a shopper should not have to scroll back to find it.
import { crossedPrice, egp, shownPrice } from "../../../../../lib/store/money";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../../../lib/landing/public-reader";
import { storePixels } from "../../../pixels";
import { StorePixels } from "../../../../../components/store/pixels";
import { collectionsFor } from "../../../collections";
import { storeMeta, storeDescription, withBrand } from "../../../metadata";
import { shippingFrom, storePath } from "../../../../../lib/store/slice";
import { applyOverrides, sectionPad, themeById } from "../../../../../lib/store/themes";
import { Eyebrow, StoreFooter, StoreHeader, TrustBadges } from "../../../../../components/store/shell";
import BuyForm from "./buy-form";
import AddToCart from "../../../../../components/store/add-to-cart";
import StickyBuy from "../../../../../components/store/sticky-buy";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string; id: string }> }): Promise<Metadata> {
  const { slug, id } = await params;
  const meta = await storeMeta(slug);
  const read = await publicReader().from("store_products").select("name").eq("id", id).maybeSingle();
  const name = ((read.data as { name?: string } | null)?.name ?? "").trim();
  return { title: withBrand(name || null, meta.brand), description: storeDescription(meta, name || null) };
}

// What the customer is told about delivery. Zero everywhere is «شحن مجاني» — saying «يبدأ من 0 ج.م»
// for a store that charges nothing reads like a price that was forgotten. A real price keeps the
// «يبدأ من» because it depends on the governorate.
function shippingLine(shipping: number | null, currency: string): string {
  if (shipping === null) return "الشحن بيتحدد حسب المحافظة";
  if (shipping === 0) return "شحن مجاني";
  return `الشحن يبدأ من ${egp(shipping, currency)}`;
}

type Facts = { name?: string; brandName?: string; price?: number; wasPrice?: number; images?: string[]; specs?: Array<{ label: string; value: string }>; inBox?: string[] };

export default async function ProductPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,headline,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const store = page.data as {
    id: string;
    workspace_id: string;
    headline: string | null;
    body?: { theme?: string; themeOverrides?: Record<string, string | number>; facts?: Facts; options?: { shipping?: Record<string, number>; contact?: { phone?: string; whatsapp?: string } } };
  } | null;
  if (!store) return notFound();

  const product = await sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,currency,image_url")
    .eq("id", id)
    .eq("workspace_id", store.workspace_id)
    .maybeSingle();
  const row = product.data as { id: string; name: string; price: number | null; sale_price: number | null; displayed_price: number | null; currency: string | null; image_url: string | null } | null;
  if (!row) return notFound();

  // The options this product is sold in. Only the live ones: a variant switched off is one the shop
  // stopped selling, and showing it greyed out would be a button that never works.
  const variantRead = await sb
    .from("store_variants")
    .select("id,label,price,stock,position")
    .eq("product_id", row.id)
    .eq("active", true)
    .order("position")
    .order("created_at");
  const variants = ((variantRead.data ?? []) as Array<{ id: string; label: string; price: number | null; stock: number | null }>).map((variant) => ({
    id: variant.id,
    label: variant.label,
    price: variant.price === null ? null : Number(variant.price),
    stock: variant.stock,
  }));
  const facts = store.body?.facts ?? {};
  const rates = store.body?.options?.shipping ?? {};
  const currency = row.currency ?? "ج.م";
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
  const images = row.image_url ? [row.image_url, ...gallery.filter((url) => url !== row.image_url)].slice(0, 5) : gallery;
  const brand = (store.body?.facts as { brandName?: string } | undefined)?.brandName?.trim() || "المتجر";
  const theme = applyOverrides(themeById(store.body?.theme), store.body?.themeOverrides);
  const shipping = shippingFrom(rates);

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = Boolean(store.body?.options?.contact?.phone?.trim() || store.body?.options?.contact?.whatsapp?.trim());

  return (
    <div style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <style>{`@media (max-width: 640px){.store-sticky{display:flex !important}}`}</style>
      <StoreHeader slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={await collectionsFor(store.workspace_id)} />
      <StorePixels pixels={await storePixels(slug)} />
      <main style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        <nav style={{ padding: "14px 0", fontSize: 12, color: theme.muted }}>
          <Link href={storePath(slug)} style={{ color: theme.muted, textDecoration: "none", fontWeight: 700 }}>المتجر</Link>
          <span> / </span>
          <span>{row.name}</span>
        </nav>

        <section style={{ display: "grid", gap: 28, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", padding: `0 0 ${sectionPad(true)}`, alignItems: "center" }}>
          <div>
            <div style={{ border: `1px solid ${theme.line}`, background: theme.card, borderRadius: theme.radius, overflow: "hidden", aspectRatio: "1 / 1" }}>
              {images[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={images[0]} alt={row.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              ) : null}
            </div>
            {images.length > 1 ? (
              <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gridTemplateColumns: `repeat(${Math.min(images.length, 5)}, 1fr)`, gap: 8 }}>
                {images.map((url) => (
                  <li key={url} style={{ border: `1px solid ${theme.line}`, borderRadius: theme.radius, overflow: "hidden", aspectRatio: "1 / 1", background: theme.card }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt={row.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div>
            <Eyebrow theme={theme}>{brand}</Eyebrow>
            <h1 style={{ fontSize: `clamp(24px, 5vw, ${theme.h2.size + 6}px)`, lineHeight: 1.4, fontWeight: 700, margin: "8px 0 0" }}>{row.name}</h1>
            <p style={{ margin: "14px 0 0", display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
              {/* A product sold in sizes does not have one price: the cheapest option is where its price
                  starts, and the picker below carries each option's own price. Showing the product's own
                  price while the chosen option costs more would be a number the customer then watches
                  change at the cart. */}
              <strong style={{ fontSize: 26, fontWeight: 700, color: theme.ink }}>
                {price === null ? "السعر مش مسجّل" : variants.length ? `من ${egp(Math.min(...variants.map((variant) => variant.price ?? price)), currency)}` : egp(price, currency)}
              </strong>
              {wasPrice ? (
                <span style={{ fontSize: 15, color: theme.muted, textDecoration: "line-through" }}>{egp(wasPrice, currency)}</span>
              ) : null}
            </p>
            {shipping !== null ? (
              <p style={{ margin: "6px 0 0", fontSize: 13, color: theme.muted }}>
                {shippingLine(shipping, currency)} · الدفع عند الاستلام
              </p>
            ) : (
              <p style={{ margin: "6px 0 0", fontSize: 13, color: theme.ink, fontWeight: 700 }}>! مفيش أسعار شحن مسجّلة — الطلب هيتوقف على المحافظة.</p>
            )}
            <TrustBadges theme={theme} />

            <div id="order" style={{ marginTop: 22 }}>
              {price !== null ? <AddToCart slug={slug} productId={row.id} theme={theme} variants={variants} basePrice={price} /> : null}
              {variants.length ? (
                <p style={{ margin: "10px 0 0", fontSize: 13, color: theme.muted, lineHeight: theme.body.line }}>
                  المنتج ده ليه {variants.length} خيار — اختاري الخيار، ضيفيه للسلة، وكمّلي الدفع عند الاستلام من السلة.
                </p>
              ) : null}
              {variants.length === 0 ? <BuyForm
                slug={slug}
                productId={row.id}
                productName={row.name}
                price={price}
                currency={currency}
                governorates={Object.keys(rates)}
                shippingFrom={shipping}
                theme={theme}
              /> : null}
            </div>

            {sameProduct && Array.isArray(facts.specs) && facts.specs.length ? (
              <section style={{ marginTop: 26 }}>
                <Eyebrow theme={theme}>المواصفات</Eyebrow>
                <dl style={{ margin: "10px 0 0", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 18px", fontSize: 13 }}>
                  {facts.specs.slice(0, 10).map((spec) => (
                    <div key={spec.label} style={{ display: "flex", justifyContent: "space-between", gap: 10, borderBottom: `1px solid ${theme.line}`, paddingBottom: 6 }}>
                      <dt style={{ color: theme.muted }}>{spec.label}</dt>
                      <dd style={{ margin: 0, fontWeight: 700 }}>{spec.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
          </div>
        </section>
      </main>

      {/* The phone bar: the price and the way to buy, always within reach. */}
      <StickyBuy
        theme={theme}
        price={price}
        currency={currency}
        fromPrice={variants.length ? Math.min(...variants.map((variant) => variant.price ?? price ?? 0)) : price}
        hasVariants={variants.length > 0}
      />

      <div style={{ height: 72 }} />
      <StoreFooter slug={slug} brand={brand} theme={theme} hasContact={contactReady} />
    </div>
  );
}
