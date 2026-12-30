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
import { StoreHeroMedia } from "../../../components/store/hero-media";
import { fallbackHero, readHero } from "../../../lib/store/hero";
import { StoreSections } from "../../../components/store/sections";
import { StoreMarquee } from "../../../components/store/marquee";
import { ProductImage } from "../../../components/store/product-image";
import { QuickAdd } from "../../../components/store/quick-add";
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
  // The opening frame: the film or photograph the merchant set, or the shop's own first product photo.
  // One frame, never a carousel — a shopper swipes past a slideshow before it has turned once.
  const heroMedia = readHero((store.body?.options as { hero?: unknown } | undefined)?.hero) ?? fallbackHero(rows.map((row) => row.image_url));
  const heroTitle = store.headline?.trim() || brand;
  const first = rows[0] ?? null;
  const second = rows[1] ?? null;
  const heroHref = first ? storePath(slug, `p/${first.id}`) : "#products";
  // The editorial band between the shelf and the promises: the same kind of media, shorter, and only
  // when the shop actually holds a second picture to show.
  const bandMedia = readHero((store.body?.options as { editorial?: unknown } | undefined)?.editorial)
    ?? (second ? fallbackHero([second.image_url]) : null);

  // One read for the header and for the shelf's own "view all".
  const groups = await collectionsFor(store.workspace_id);
  const firstGroup = groups[0] ?? null;
  const viewAllHref = firstGroup ? storePath(slug, `collection/${encodeURIComponent(firstGroup)}`) : storePath(slug);

  const sectionInput = { slug, productCount: rows.length, shipping, offer };
  const features = storeFeatures(sectionInput);
  const faqs = storeFaqs(sectionInput);

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = store.hasContact;

  return (
    <div className="st-page" dir="ltr" lang="en" style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={groups} />
      <StorePixels pixels={await storePixels(slug)} />
      {heroMedia ? (
        <StoreHeroMedia media={heroMedia} eyebrow={brand} title={heroTitle} line={heroLine} href={heroHref} label="Shop now" theme={theme} />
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
                  <div style={{ padding: "14px 14px 0" }}>
                    <strong className="st-display" style={{ display: "block", fontSize: 15.5, lineHeight: 1.6, fontWeight: 700 }}>{product.name}</strong>
                  </div>
                </Link>
                {/* The price and the button sit outside the link: a button inside a link is a tap the
                    browser has to guess about, and half the guesses open the product instead. */}
                <div style={{ padding: "8px 14px 16px" }}>
                  <span className="st-num" style={{ display: "block", fontSize: 16, fontWeight: 800, color: theme.ink }}>
                    {shownPrice(product) === null ? "Price not set" : egp(shownPrice(product), product.currency ?? "EGP")}
                  </span>
                  {shownPrice(product) === null ? null : (
                    <QuickAdd slug={slug} productId={product.id} theme={theme} hasVariants={false} />
                  )}
                </div>
              </li>
            ))}
          </ul>
          {rows.length ? (
            <div style={{ display: "flex", justifyContent: "center", marginTop: 26 }}>
              <Link
                href={viewAllHref}
                style={{
                  display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 46, padding: "0 34px",
                  border: `1px solid ${theme.accent}`, color: theme.accent, borderRadius: theme.button.radius,
                  fontFamily: theme.fontDisplay, fontSize: 12, fontWeight: 700, letterSpacing: 1.4, textTransform: "uppercase", textDecoration: "none",
                }}
              >
                {firstGroup ? `View all ${firstGroup}` : "View all"}
              </Link>
            </div>
          ) : null}
        </section>
      </main>
      {bandMedia ? (
        <StoreHeroMedia
          media={bandMedia}
          eyebrow={brand}
          title={second ? second.name : brand}
          line={offer}
          href={second ? storePath(slug, `p/${second.id}`) : storePath(slug)}
          label="View all"
          theme={theme}
          tall={false}
        />
      ) : null}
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
