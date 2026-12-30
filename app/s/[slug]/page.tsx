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
import { sectionPad } from "../../../lib/store/themes";
import { storePage } from "../../../lib/store/page";
import { Eyebrow, StoreFooter, StoreHeader } from "../../../components/store/shell";
import { StoreHero } from "../../../components/store/hero";
import HeroSlider, { type HeroSlide } from "../../../components/store/hero-slider";
import { StoreSections } from "../../../components/store/sections";
import { StoreMarquee } from "../../../components/store/marquee";
import { ProductImage } from "../../../components/store/product-image";
import { allFree, cheapestRate, shippingPlaces, storeFaqs, storeFeatures } from "../../../lib/store/sections";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const meta = await storeMeta(slug);
  return { title: meta.brand, description: storeDescription(meta) };
}

type ProductRow = { id: string; name: string; price: number | null; sale_price?: number | null; displayed_price?: number | null; currency: string | null; image_url: string | null; created_at?: string | null };

export default async function StorePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams?: Promise<{ theme?: string }> }) {
  const { slug } = await params;
  // A look can be tried without publishing it: `?theme=impact` renders this store in that theme and
  // writes nothing. A merchant comparing five looks should not have to publish each one to see it, and
  // an unlisted theme name falls back to the page's own rather than to a blank page.
  const preview = (await searchParams)?.theme ?? null;
  // One read for the whole store: the brand, the look, and whether a contact link is worth showing.
  // The home page keeps its own composition (the hero runs edge to edge above the products), so it
  // takes the read and the tokens without the shared frame.
  const store = await storePage(slug, preview);
  if (!store) return notFound();
  const { brand, theme } = store;
  const sb = publicReader();
  const products = await sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,currency,image_url,created_at")
    .eq("workspace_id", store.workspace_id)
    .eq("active", true)
    .limit(24);
  const rows = (products.data ?? []) as ProductRow[];
  // Everything below the products is read from the store's own numbers: how many products it holds,
  // what it charges to ship where, and the one banner line the merchant wrote. Nothing is invented.
  const shipping = store.body.options?.shipping ?? null;
  const offer = store.body.options?.offer?.trim() || null;
  const places = shippingPlaces(shipping);
  const free = allFree(shipping);
  const cheapest = cheapestRate(shipping);
  const heroLine = rows.length
    ? `${rows.length} products · Cash on delivery · ${free ? "Free shipping" : places.length ? `Shipping to ${places.length} governorates${cheapest === null ? "" : ` from ${cheapest} EGP`}` : "Nationwide shipping"}`
    : "Products appear here as soon as they sync from your shop.";
  // The opening band: the slides the merchant wrote in her page options, or — when she wrote none — the
  // products she actually holds, with their own pictures and prices. A shop with one picture gets the
  // plain band, not a carousel with a single frame.
  const written = Array.isArray((store.body?.options as { slides?: unknown } | undefined)?.slides)
    ? ((store.body?.options as { slides: Array<Record<string, unknown>> }).slides ?? [])
    : [];
  const configured: HeroSlide[] = written
    .map((item) => {
      const image = typeof item.image === "string" ? item.image.trim() : "";
      const title = typeof item.title === "string" ? item.title.trim() : "";
      if (!image || !title) return null;
      const href = typeof item.href === "string" && item.href.trim() ? item.href.trim() : storePath(slug);
      return {
        image,
        title,
        line: typeof item.line === "string" && item.line.trim() ? item.line.trim() : null,
        href: href.startsWith("/") || href.startsWith("http") ? href : storePath(slug, href),
        label: typeof item.label === "string" && item.label.trim() ? item.label.trim() : "Shop now",
      };
    })
    .filter((item): item is HeroSlide => item !== null)
    .slice(0, 6);
  const fromProducts: HeroSlide[] = rows
    .filter((product) => Boolean(product.image_url))
    .slice(0, 3)
    .map((product) => {
      const shown = shownPrice(product);
      return {
        image: product.image_url as string,
        title: product.name,
        line: shown === null ? null : `${egp(shown, product.currency ?? "ج.م")} · Cash on delivery`,
        href: storePath(slug, `p/${product.id}`),
        label: "Shop now",
      };
    });
  const slides: HeroSlide[] = configured.length ? configured : fromProducts;

  const sectionInput = { slug, productCount: rows.length, shipping, offer };
  const features = storeFeatures(sectionInput);
  const faqs = storeFaqs(sectionInput);

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = store.hasContact;

  return (
    <div className="st-page" dir="ltr" lang="en" style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={await collectionsFor(store.workspace_id)} />
      <StorePixels pixels={await storePixels(slug)} />
      {slides.length > 1 ? (
        <HeroSlider slides={slides} theme={theme} eyebrow={brand} />
      ) : (
        <StoreHero brand={brand} headline={store.headline} theme={theme} products={rows} line={heroLine} />
      )}
      <main style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        {/* The opening screen, in the composition this theme asks for. It sits outside <main> so a
            band theme can run edge to edge instead of floating in white strips. */}
        <section style={{ padding: sectionPad(true) }}>
          <Eyebrow theme={theme}>Products</Eyebrow>
          {products.error ? (
            <p style={{ color: theme.ink, fontWeight: 700, marginTop: 12 }}>! Could not load the products — try refreshing the page.</p>
          ) : null}
          {!rows.length && !products.error ? (
            /* The visitor is not the owner. «زامني المتجر من البراند برين» is an instruction to the
               merchant, printed to a shopper who has no such button. A shopper gets a neutral line;
               the owner's own screens (/products) carry the instruction. */
            <p style={{ marginTop: 12, fontSize: 14, color: theme.muted }}>The shop is getting ready — products appear here shortly.</p>
          ) : null}
          {/* A grid that assumes a full row leaves half the page empty for a shop with two products.
              One product gets a single wide card, two get a pair, three or more get the usual grid. */}
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              // One card size for one product or twelve: a shop with a single product used to stretch its
              // card across half the screen, which reads as a page still loading. 260px is a product
              // picture at a phone's width, and the row fills itself as the catalogue grows.
              margin: "18px auto 0",
              justifyItems: "stretch",
            }}
            className="st-grid"
          >
            {rows.map((product) => (
              <li key={product.id} className="st-tile" style={{ position: "relative", background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, overflow: "hidden" }}>
                {/* «جديد» is a fact about the row, not a marketing claim: a product added in the last
                    fortnight. Nothing here invents «best seller» — that needs order history we can count. */}
                {(() => {
                  const fresh = product.created_at ? Date.now() - Date.parse(product.created_at) < 14 * 86400000 : false;
                  if (!fresh) return null;
                  return (
                    <span style={{ position: "absolute", top: 10, insetInlineStart: 10, zIndex: 2, background: theme.accent, color: theme.accentInk, fontSize: 10, fontWeight: 700, letterSpacing: 1.4, padding: "4px 8px", borderRadius: theme.radius, textTransform: "uppercase" }}>New</span>
                  );
                })()}

                <Link href={storePath(slug, `p/${product.id}`)} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
                  <ProductImage src={product.image_url} name={product.name} theme={theme} ratio={theme.grid.ratio} radius={`${theme.radius}px ${theme.radius}px 0 0`} />
                  <div style={{ padding: "14px 14px 16px" }}>
                    <strong className="st-display" style={{ display: "block", fontSize: 15.5, lineHeight: 1.6, fontWeight: 700 }}>{product.name}</strong>
                    <span className="st-num" style={{ display: "block", marginTop: 8, fontSize: 16, fontWeight: 800, color: theme.ink }}>
                      {shownPrice(product) === null ? "Price not set" : egp(shownPrice(product), product.currency ?? "ج.م")}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <StoreMarquee
        theme={theme}
        items={[
          "Cash on delivery",
          free ? "Free shipping" : "Nationwide shipping",
          "14-day returns",
          "No account needed",
        ]}
      />
      <StoreSections theme={theme} features={features} faqs={faqs} offer={offer} />
      <StoreFooter menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={contactReady} />
    </div>
  );
}
