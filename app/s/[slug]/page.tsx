// A store's front page: the hero, then the products it actually holds.
//
// The frame (header, navigation, footer) is shared with the product page so the two cannot drift
// apart. Nothing here invents a product, a price or a picture: a row without a price says so, and a
// store with no products says that instead of showing an empty grid.
import { egp, shownPrice } from "../../../lib/store/money";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../lib/landing/public-reader";
import { storePixels } from "../pixels";
import { StorePixels } from "../../../components/store/pixels";
import { collectionsFor } from "../collections";
import { storeMeta, storeDescription, withBrand } from "../metadata";
import { storePath } from "../../../lib/store/slice";
import { applyOverrides, sectionPad, themeById } from "../../../lib/store/themes";
import { Eyebrow, StoreFooter, StoreHeader } from "../../../components/store/shell";
import { StoreHero } from "../../../components/store/hero";
import { StoreSections } from "../../../components/store/sections";
import { allFree, cheapestRate, shippingPlaces, storeFaqs, storeFeatures } from "../../../lib/store/sections";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = await storeMeta(slug);
  return { title: meta.brand, description: storeDescription(meta) };
}

type ProductRow = { id: string; name: string; price: number | null; sale_price?: number | null; displayed_price?: number | null; currency: string | null; image_url: string | null };

async function storeFor(slug: string) {
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,headline,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (page.data as { id: string; workspace_id: string; headline: string | null; body?: { slug?: string; theme?: string; themeOverrides?: Record<string, string | number>; facts?: { brandName?: string }; options?: { shipping?: Record<string, number>; offer?: string; contact?: { phone?: string; whatsapp?: string } } } } | null) ?? null;
}

export default async function StorePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams?: Promise<{ theme?: string }> }) {
  const { slug } = await params;
  // A look can be tried without publishing it: `?theme=impact` renders this store in that theme and
  // writes nothing. A merchant comparing five looks should not have to publish each one to see it, and
  // an unlisted theme name falls back to the page's own rather than to a blank page.
  const preview = (await searchParams)?.theme ?? null;
  const found = await storeFor(slug);
  if (!found) return notFound();
  const store = found;
  // The wordmark is the brand's name, not the page's headline: a headline is a sentence and reads as
  // one in a 60px header.
  const brand = store.body?.facts?.brandName?.trim() || "المتجر";
  // The look this page chose. A page from before the choice existed wears Prestige, so nothing that is
  // already published changes appearance under the merchant.
  const theme = applyOverrides(themeById(preview ?? store.body?.theme), store.body?.themeOverrides);
  const sb = publicReader();
  const products = await sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,currency,image_url")
    .eq("workspace_id", store.workspace_id)
    .eq("active", true)
    .limit(24);
  const rows = (products.data ?? []) as ProductRow[];
  // Everything below the products is read from the store's own numbers: how many products it holds,
  // what it charges to ship where, and the one banner line the merchant wrote. Nothing is invented.
  const shipping = store.body?.options?.shipping ?? null;
  const offer = store.body?.options?.offer?.trim() || null;
  const places = shippingPlaces(shipping);
  const free = allFree(shipping);
  const cheapest = cheapestRate(shipping);
  const heroLine = rows.length
    ? `${rows.length} منتج متاح · الدفع عند الاستلام · ${free ? "شحن مجاني" : places.length ? `شحن لـ${places.length} محافظة${cheapest === null ? "" : ` من ${cheapest} ج.م`}` : "شحن لكل المحافظات"}`
    : "المنتجات هتظهر هنا أول ما تتزامن من المتجر.";
  const sectionInput = { slug, productCount: rows.length, shipping, offer };
  const features = storeFeatures(sectionInput);
  const faqs = storeFaqs(sectionInput);

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = Boolean(store.body?.options?.contact?.phone?.trim() || store.body?.options?.contact?.whatsapp?.trim());

  return (
    <div style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={await collectionsFor(store.workspace_id)} />
      <StorePixels pixels={await storePixels(slug)} />
      <StoreHero brand={brand} headline={store.headline} theme={theme} products={rows} line={heroLine} />
      <main style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        {/* The opening screen, in the composition this theme asks for. It sits outside <main> so a
            band theme can run edge to edge instead of floating in white strips. */}
        <section style={{ padding: sectionPad(true) }}>
          <Eyebrow theme={theme}>المنتجات</Eyebrow>
          {products.error ? (
            <p style={{ color: "#a11", fontWeight: 700, marginTop: 12 }}>قراية المنتجات فشلت: {products.error.message}</p>
          ) : null}
          {!rows.length && !products.error ? (
            /* The visitor is not the owner. «زامني المتجر من البراند برين» is an instruction to the
               merchant, printed to a shopper who has no such button. A shopper gets a neutral line;
               the owner's own screens (/products) carry the instruction. */
            <p style={{ marginTop: 12, fontSize: 14, color: theme.muted }}>المتجر بيتجهّز — المنتجات هتظهر هنا قريب.</p>
          ) : null}
          {/* A grid that assumes a full row leaves half the page empty for a shop with two products.
              One product gets a single wide card, two get a pair, three or more get the usual grid. */}
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              display: "grid",
              gap: 22,
              ...(rows.length === 1
                ? { margin: "18px auto 0", maxWidth: 460, gridTemplateColumns: "minmax(0, 1fr)" }
                : rows.length === 2
                  ? { margin: "18px auto 0", maxWidth: 820, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))" }
                  : { margin: "18px 0 0", gridTemplateColumns: `repeat(auto-fill, minmax(${theme.grid.min}px, 1fr))` }),
            }}
          >
            {rows.map((product) => (
              <li key={product.id} style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius }}>
                <Link href={storePath(slug, `p/${product.id}`)} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
                  <div style={{ aspectRatio: theme.grid.ratio, overflow: "hidden", background: theme.paper, borderRadius: `${theme.radius}px ${theme.radius}px 0 0` }}>
                    {product.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={product.image_url} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", display: "block" }} />
                    ) : null}
                  </div>
                  <div style={{ padding: "14px 14px 16px" }}>
                    <strong style={{ display: "block", fontSize: 15, lineHeight: 1.6, fontWeight: 700 }}>{product.name}</strong>
                    <span style={{ display: "block", marginTop: 8, fontSize: 15, fontWeight: 700, color: theme.accent }}>
                      {shownPrice(product) === null ? "السعر مش مسجّل" : egp(shownPrice(product), product.currency ?? "ج.م")}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <StoreSections theme={theme} features={features} faqs={faqs} offer={offer} />
      <StoreFooter slug={slug} brand={brand} theme={theme} hasContact={contactReady} />
    </div>
  );
}
