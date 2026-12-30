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
import { StoreSections } from "../../../components/store/sections";
import { readSections } from "../../../lib/store/page-sections";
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
  const writtenHero = (store.body.options as { hero?: { headline?: unknown; eyebrow?: unknown; line?: unknown } } | undefined)?.hero;
  const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
  const heroWritten = { headline: text(writtenHero?.headline), eyebrow: text(writtenHero?.eyebrow), line: text(writtenHero?.line) };
  const heroHeadline = heroWritten.headline ?? "Skin, considered.";
  const heroEyebrow = heroWritten.eyebrow ?? "New season";
  const shipping = store.body.options?.shipping ?? null;
  const offer = store.body.options?.offer?.trim() || null;
  const places = shippingPlaces(shipping);
  const free = allFree(shipping);
  const cheapest = cheapestRate(shipping);
  // The banner's own two lines. The merchant writes them in options.hero; without her words the shop
  // uses its own voice, and never a count of products or governorates.
  const heroLine = heroWritten.line ?? "Clean formulas, made for Egyptian skin.";

  // One read for the header and for the shelf's own "view all".
  const groups = await collectionsFor(store.workspace_id);
  const firstGroup = groups[0] ?? null;
  const viewAllHref = firstGroup ? storePath(slug, `collection/${encodeURIComponent(firstGroup)}`) : storePath(slug);

  // The editorial block: one wide picture with one line on it. The merchant writes it in
  // options.editorial {image, title, line}; without it, the shop's own second product photo carries it.
  const writtenEditorial = (store.body?.options as { editorial?: { image?: unknown; title?: unknown; line?: unknown } } | undefined)?.editorial;
  const secondRow = rows[1] ?? null;
  const editorialImage = typeof writtenEditorial?.image === "string" && writtenEditorial.image.trim()
    ? writtenEditorial.image.trim()
    : secondRow?.image_url ?? null;
  const editorial = editorialImage
    ? {
        image: editorialImage,
        title: typeof writtenEditorial?.title === "string" && writtenEditorial.title.trim()
          ? writtenEditorial.title.trim()
          : "Skin, considered.",
        line: typeof writtenEditorial?.line === "string" && writtenEditorial.line.trim() ? writtenEditorial.line.trim() : null,
      }
    : null;

  const sectionInput = { slug, productCount: rows.length, shipping, offer };
  const features = storeFeatures(sectionInput);
  const faqs = storeFaqs(sectionInput);

  // A shop with no published phone gets no «تواصل» link: an empty contact page is worse than none.
  const contactReady = store.hasContact;

  return (
    <div className="st-page" dir="ltr" lang="en" style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <StoreHeader menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={contactReady} collections={groups} />
      <StorePixels pixels={await storePixels(slug)} />
      <StoreHero
        brand={brand}
        // The banner speaks in the shop's voice, not the dashboard's: a brand sentence, one line under
        // it, and nothing counted. A product count and a shipping rate belong on the product page, not
        // in the first thing a shopper reads.
        headline={heroHeadline}
        eyebrow={heroEyebrow}
        theme={theme}
        products={rows}
        line={heroLine}
      />
      <main style={{ flex: 1, width: "100%", maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        {/* The opening screen, in the composition this theme asks for. It sits outside <main> so a
            band theme can run edge to edge instead of floating in white strips. */}
        <section id="products" style={{ padding: sectionPad(true) }}>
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
              <li key={product.id} className="st-tile">
                {/* «New» is a fact about the row, not a marketing claim: a product added in the last
                    fortnight. Nothing here invents «best seller» — that needs order history we can count. */}
                <Link href={storePath(slug, `p/${product.id}`)} style={{ textDecoration: "none", color: "inherit", display: "block" }}>
                  <div className="st-tile-media">
                    <ProductImage src={product.image_url} name={product.name} theme={theme} ratio={theme.grid.ratio} radius="2px" />
                    {(() => {
                      const fresh = product.created_at ? Date.now() - Date.parse(product.created_at) < 14 * 86400000 : false;
                      if (!fresh) return null;
                      return (
                        <span style={{ position: "absolute", top: 10, insetInlineStart: 10, zIndex: 2, background: theme.accent, color: theme.accentInk, fontSize: 10, fontWeight: 700, letterSpacing: 1.4, padding: "4px 8px", textTransform: "uppercase" }}>New</span>
                      );
                    })()}
                    {shownPrice(product) === null ? null : (
                      <div className="st-tile-add">
                        <QuickAdd slug={slug} productId={product.id} theme={theme} hasVariants={false} />
                      </div>
                    )}
                  </div>
                  <div style={{ padding: "12px 2px 0" }}>
                    <strong className="st-tile-name st-display">{product.name}</strong>
                    <span className="st-tile-price st-num">
                      {shownPrice(product) === null ? "Price not set" : egp(shownPrice(product), product.currency ?? "EGP")}
                    </span>
                  </div>
                </Link>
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
      {editorial ? (
        <section style={{ position: "relative", overflow: "hidden", background: theme.accent, color: "#fff" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={editorial.image} alt="" style={{ width: "100%", height: "clamp(280px, 46vw, 520px)", objectFit: "cover", display: "block" }} />
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(58,22,36,.78) 0%, rgba(58,22,36,.28) 55%, rgba(58,22,36,.08) 100%)" }} />
          <div
            style={{
              position: "absolute", inset: 0, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 10,
              maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px clamp(28px, 5vw, 56px)`,
            }}
          >
            <h2 className="st-display" style={{ margin: 0, fontSize: "clamp(28px, 4.4vw, 54px)", lineHeight: 1.08, fontWeight: 400, letterSpacing: "-0.02em", maxWidth: "20ch" }}>
              {editorial.title}
            </h2>
            {editorial.line ? <p style={{ margin: 0, fontSize: 16, lineHeight: 1.7, opacity: 0.92, maxWidth: "52ch" }}>{editorial.line}</p> : null}
          </div>
        </section>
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
      <StoreSections theme={theme} features={features} faqs={faqs} offer={offer} sections={readSections(store.body.sections)} />
      <StoreFooter menu={store.menu} slug={slug} brand={brand} theme={theme} hasContact={contactReady} />
    </div>
  );
}
