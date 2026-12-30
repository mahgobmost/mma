// A store's front page: the hero, then the products it actually holds.
//
// The frame (header, navigation, footer) is shared with the product page so the two cannot drift
// apart. Nothing here invents a product, a price or a picture: a row without a price says so, and a
// store with no products says that instead of showing an empty grid.
import Link from "next/link";
import { notFound } from "next/navigation";
import { publicReader } from "../../../lib/landing/public-reader";
import { storePath } from "../../../lib/store/slice";
import { applyOverrides, sectionPad, themeById } from "../../../lib/store/themes";
import { Eyebrow, StoreFooter, StoreHeader, TrustBadges } from "../../../components/store/shell";

export const dynamic = "force-dynamic";

type ProductRow = { id: string; name: string; price: number | null; currency: string | null; image_url: string | null };

async function storeFor(slug: string) {
  const sb = publicReader();
  const page = await sb
    .from("landing_pages")
    .select("id,workspace_id,headline,body")
    .eq("body->>slug", slug)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (page.data as { id: string; workspace_id: string; headline: string | null; body?: { slug?: string; theme?: string; themeOverrides?: Record<string, string | number>; facts?: { brandName?: string } } } | null) ?? null;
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
    .select("id,name,price,currency,image_url")
    .eq("workspace_id", store.workspace_id)
    .eq("active", true)
    .limit(24);
  const rows = (products.data ?? []) as ProductRow[];

  return (
    <div style={{ background: theme.paper, color: theme.ink, fontFamily: theme.font, minHeight: "100vh" }}>
      <StoreHeader slug={slug} brand={brand} theme={theme} />
      <main style={{ maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px` }}>
        {/* The opening screen. Each theme opens differently — stacked, split with the first product, or
            a solid band — because a shopper decides in one screen whether this shop looks like the thing
            they were told about, and five looks that differ only in colour are one look. */}
        {theme.hero === "band" ? (
          // The band spans the content column, not the viewport: a negative margin here pushed it past the
          // page's own padding and cut the headline off at the right edge on a wide screen.
          <section style={{ background: theme.ink, color: theme.accentInk, padding: `${sectionPad()}px 0`, borderRadius: theme.radius }}>
            <div style={{ paddingInline: theme.gutter, boxSizing: "border-box" }}>
              <span style={{ fontSize: theme.label.size, fontWeight: theme.label.weight, letterSpacing: theme.label.letter, color: theme.accentInk, opacity: 0.75 }}>{brand}</span>
              <h1 style={{ fontSize: `clamp(26px, 5.2vw, ${Math.round(theme.h1.size * 1.1)}px)`, lineHeight: 1.2, fontWeight: 800, letterSpacing: theme.h1.letter, margin: "12px 0 0", maxWidth: 820 }}>
                {store.headline ?? brand}
              </h1>
              <p style={{ margin: "16px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, maxWidth: 640, color: theme.accentInk, opacity: 0.85 }}>
                {rows.length ? `${rows.length} منتج متاح · الدفع عند الاستلام · شحن لكل المحافظات` : "المنتجات هتظهر هنا أول ما تتزامن من المتجر."}
              </p>
              <div style={{ marginTop: 18 }}>
                <TrustBadges theme={theme} />
              </div>
            </div>
          </section>
        ) : theme.hero === "split" ? (
          <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}`, display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", alignItems: "center" }}>
            <div>
              <Eyebrow theme={theme}>{brand}</Eyebrow>
              <h1 style={{ fontSize: `clamp(28px, 6vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter, margin: "10px 0 0" }}>
                {store.headline ?? brand}
              </h1>
              <p style={{ margin: "14px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 560 }}>
                {rows.length ? `${rows.length} منتج متاح · الدفع عند الاستلام · شحن لكل المحافظات` : "المنتجات هتظهر هنا أول ما تتزامن من المتجر."}
              </p>
              <div style={{ marginTop: 16 }}>
                <TrustBadges theme={theme} />
              </div>
            </div>
            {rows[0]?.image_url ? (
              <div style={{ borderRadius: theme.radius, overflow: "hidden", border: `1px solid ${theme.line}`, background: theme.card, aspectRatio: theme.grid.ratio, maxHeight: 420 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={rows[0].image_url} alt={rows[0].name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              </div>
            ) : null}
          </section>
        ) : (
          <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
            <Eyebrow theme={theme}>المتجر</Eyebrow>
            <h1 style={{ fontSize: `clamp(28px, 6vw, ${theme.h1.size}px)`, lineHeight: theme.h1.line, fontWeight: theme.h1.weight, letterSpacing: theme.h1.letter, margin: "10px 0 0", maxWidth: 760 }}>
              {store.headline ?? brand}
            </h1>
            <p style={{ margin: "14px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 620 }}>
              {rows.length ? `${rows.length} منتج متاح · الدفع عند الاستلام · شحن لكل المحافظات` : "المنتجات هتظهر هنا أول ما تتزامن من المتجر."}
            </p>
            <TrustBadges theme={theme} />
          </section>
        )}

        <section style={{ padding: sectionPad(true) }}>
          <Eyebrow theme={theme}>المنتجات</Eyebrow>
          {products.error ? (
            <p style={{ color: "#a11", fontWeight: 700, marginTop: 12 }}>قراية المنتجات فشلت: {products.error.message}</p>
          ) : null}
          {!rows.length && !products.error ? (
            <p style={{ marginTop: 12, fontSize: 14, color: theme.muted }}>مفيش منتجات متزامنة لسه — زامني المتجر من البراند برين.</p>
          ) : null}
          <ul style={{ listStyle: "none", padding: 0, margin: "18px 0 0", display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${theme.grid.min}px, 1fr))`, gap: 22 }}>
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
                      {product.price === null ? "السعر مش مسجّل" : `${Math.round(product.price)} ${product.currency ?? "ج.م"}`}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <StoreFooter slug={slug} brand={brand} theme={theme} />
    </div>
  );
}
