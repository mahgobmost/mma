// The opening screen of a store, in the composition its theme asks for.
//
// A hero is the one screen a shopper uses to decide whether this shop is the thing they were told
// about. Five themes that differ only in colour are one theme, and a hero that is a headline on an
// empty half of the screen reads as an unfinished page — so every composition here puts a real
// product photo next to the words, and the photo is always one the store already holds. No picture
// is ever borrowed, generated or stand-in.
import type { StoreTheme } from "../../lib/store/themes";
import { sectionSpaceStyle } from "../../lib/store/section-space";
import { Eyebrow, TrustBadges } from "./shell";
import { egp, shopCurrency } from "../../lib/store/money";

export type HeroProduct = { id: string; name: string; image_url: string | null; currency?: string | null };

type HeroProps = {
  brand: string;
  /**
   * The cheapest thing the shop sells, as a number the page read from its own catalogue. Not a sentence:
   * a price written into the banner was true the day it was typed and a lie the day a price moved.
   */
  fromPrice?: number | null;
  headline: string | null;
  theme: StoreTheme;
  products: HeroProduct[];
  /** One sentence under the title, in the shop's voice. */
  line: string;
  /** The small line above the title — a season, a collection, never the shop's own name. */
  eyebrow?: string;
  /**
   * نص زرار الهيرو من لوحة التخصيص (`copy.heroCta`). الحقل ده كان بيتحفظ ومحدش بيرسمه: كل تركيبة
   * كان فيها كلامها المثبّت، فالتاجر يكتب «اطلبي دلوقتي» ويشوف «اشتري الآن».
   */
  cta?: string | null;
};

const container = (theme: StoreTheme) => ({ maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px`, boxSizing: "border-box" as const });

function Photo({ product, theme, ratio, maxHeight }: { product: HeroProduct; theme: StoreTheme; ratio: string; maxHeight?: number }) {
  return (
    <div style={{ borderRadius: theme.radius, overflow: "hidden", border: `1px solid ${theme.line}`, background: theme.card, aspectRatio: ratio, maxHeight, boxShadow: "none" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={product.image_url ?? ""} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
    </div>
  );
}

export function StoreHero({ brand, headline, theme, products, line, eyebrow, fromPrice = null, currency: shopCurrencyCode = null, cta = null }: HeroProps & { currency?: string | null }) {
  const title = headline ?? brand;
  const ctaLabel = typeof cta === "string" && cta.trim() ? cta.trim() : null;
  // One formatter for the whole shop: the banner asks `money` for the price the way the cart and the
  // product page do. No price, no line — never «من 0», never a number we made up.
  // عملة المتجر من الإعداد الأول، وعملة المنتج بديل — مش العكس. الهيرو كان بياخد عملة أول منتج بس،
  // فالمتجر بالدولار يطلع هيرو «ج.م» وكروت «$» في نفس الصفحة.
  const currency = shopCurrency(shopCurrencyCode, products.find((product) => product.currency)?.currency ?? null);
  const from = typeof fromPrice === "number" && Number.isFinite(fromPrice) && fromPrice > 0 ? fromPrice : null;
  const priceLine = from === null ? null : (
    <span data-hero-from style={{ display: "inline-flex", alignItems: "baseline", gap: 6, marginTop: 10, fontFamily: theme.fontDisplay, fontSize: "clamp(15px, 1.6vw, 18px)", fontWeight: 700, letterSpacing: "-0.01em" }}>
      من {egp(from, currency)}
    </span>
  );
  const withPhoto = products.filter((product) => Boolean(product.image_url));
  // A headline used to be the shop's own name — one word, and the type could be as large as the theme
  // says. A headline that is a sentence («إلكترونيات بتشتغل من أول مرة») set at the same size fills the
  // screen and pushes the price off it, so the type steps down with the length of the words: the same
  // size for a name, smaller for a line, and never smaller than a title.
  const titleChars = title.trim().length;
  const titleScale = titleChars <= 18 ? 1 : Math.max(0.62, 1 - (titleChars - 18) * 0.011);
  const h1 = (size: number, max: number) => ({
    fontSize: `clamp(${Math.round(size * 0.42 * titleScale)}px, ${(5.6 * titleScale).toFixed(1)}vw, ${Math.round(Math.min(size, max) * titleScale)}px)`,
    lineHeight: theme.h1.line,
    fontWeight: theme.h1.weight,
    letterSpacing: theme.h1.letter,
    margin: "10px 0 0",
  });
  /** A name fits in 16 characters of type; a sentence needs the room to break in a sane place. */
  const titleWidth = titleChars > 18 ? "26ch" : "16ch";

  if (theme.hero === "band") {
    // Full-bleed: one photograph across the whole width, a warm scrim over it, and the words sitting in
    // the quiet part of the picture. The band used to be an accent-coloured panel with a photo in a
    // column; under a strong accent that read as two pink walls around a small picture.
    const photo = withPhoto[0];
    return (
      <section style={{ position: "relative", overflow: "hidden", background: theme.accent, color: "#fff", isolation: "isolate" }}>
        {/* The picture breathes: a slow drift from 1.0 to 1.08 and back, ten seconds each way. It is
            the same motion on every theme and it stops for anyone who asked their system for less. */}
        <style>{`
.st-hero-photo{animation:st-hero-drift 20s ease-in-out infinite alternate;will-change:transform}
@keyframes st-hero-drift{from{transform:scale(1.06) translate3d(0,0,0)}to{transform:scale(1) translate3d(-1%,-.6%,0)}}
@media(prefers-reduced-motion:reduce){.st-hero-photo{animation:none}}
/* On a phone the band is the first thing a shopper sees after the header, so it carries its words
   nearer the bottom edge: a tall empty dark strip above the shelf reads as a banner that failed. */
@media(max-width:640px){
  .st-hero-band{min-height:clamp(340px,52vh,520px)!important;padding-bottom:22px!important}
${titleChars > 18 ? "" : "  .st-hero-band h1{font-size:clamp(30px,8.6vw,40px)!important}"}
}
`}</style>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="st-hero-photo"
            src={photo.image_url ?? ""}
            alt={photo.name}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          />
        ) : null}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "linear-gradient(to top, rgba(58,22,36,.9) 0%, rgba(58,22,36,.55) 42%, rgba(58,22,36,.14) 74%), linear-gradient(to left, rgba(58,22,36,.5) 0%, rgba(58,22,36,.12) 48%, rgba(58,22,36,0) 72%)",
          }}
        />
        <div
          className="st-hero-band"
          style={{
            ...container(theme),
            position: "relative",
            zIndex: 1,
            minHeight: "clamp(420px, 55vh, 680px)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
            gap: 12,
            ...sectionSpaceStyle("hero", "clamp(56px, 8vw, 96px)", "clamp(34px, 6vh, 68px)"),
          }}
        >
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.22em", textTransform: "uppercase", opacity: 0.88 }}>{eyebrow ?? "موسم جديد"}</span>
          {/* An English headline inside an Arabic page must take its own direction, or the full stop
              jumps to the front of the line. */}
          <h1 data-bidi="auto" className="st-hero-h1" style={{ ...h1(theme.h1.size, theme.h1.size), color: "#fff", maxWidth: titleWidth }}>{title}</h1>
          {priceLine}
          {line ? <p data-bidi="auto" style={{ margin: 0, fontSize: theme.body.size, lineHeight: theme.body.line, color: "#fff", opacity: 0.95, maxWidth: 520 }}>{line}</p> : null}
          <a
            href="#products"
            style={{
              alignSelf: "flex-start",
              marginTop: 8,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 54,
              padding: "0 40px",
              borderRadius: theme.button.radius,
              background: theme.accent,
              color: theme.accentInk,
              border: "1px solid rgba(255,255,255,.35)",
              fontFamily: theme.fontDisplay,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: "0.14em",
              textTransform: "uppercase",
              textDecoration: "none",
            }}
          >
            {ctaLabel ?? "اشتري الآن"}
          </a>
        </div>
      </section>
    );
  }

  if (theme.hero === "split") {
    // The picture is the hero and the words are a caption to it: one screen, one product, one line.
    // On a phone the photo runs edge to edge and the words sit under it; on a wide screen they share a
    // row. The classes come from the theme's stylesheet, so the swap is CSS and the markup stays one.
    const photo = withPhoto[0];
    return (
      <section className="st-hero">
        {photo ? (
          <div className="st-hero-media">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.image_url ?? ""} alt={photo.name} fetchPriority="high" decoding="async" />
          </div>
        ) : null}
        <div className="st-hero-copy">
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.6px", color: theme.muted, textTransform: "uppercase" }}>{brand}</span>
          <h1 data-bidi="auto" className="st-hero-title st-hero-h1" style={{ marginTop: 10 }}>{title}</h1>
          {priceLine}
          <p data-bidi="auto" className="st-hero-line">{line}</p>
          <a href="#products" className="st-hero-cta">{ctaLabel ?? "اتفرج على المنتجات"}</a>
        </div>
      </section>
    );
  }

  if (theme.hero === "reverse") {
    const words = (
      <div style={{ background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "clamp(20px, 3vw, 34px)", boxShadow: "none" }}>
        <Eyebrow theme={theme}>{brand}</Eyebrow>
        <h1 data-bidi="auto" className="st-hero-h1" style={{ ...h1(theme.h1.size, theme.h1.size), maxWidth: titleChars > 18 ? 620 : 420 }}>{title}</h1>
          {priceLine}
        <p style={{ margin: "14px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 420 }}>{line}</p>
        <div style={{ marginTop: 18 }}>
          <TrustBadges theme={theme} />
        </div>
      </div>
    );
    const photo = withPhoto[0] ? <Photo product={withPhoto[0]} theme={theme} ratio="4 / 5" maxHeight={520} /> : null;
    return (
      <section style={{ ...sectionSpaceStyle("hero", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}` }}>
        <div style={container(theme)}>
          <div style={{ display: "grid", gap: 36, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", alignItems: "center" }}>
            {photo}
            {words}
          </div>
        </div>
      </section>
    );
  }

  if (theme.hero === "mosaic") {
    // Words on one side, two real product photos stacked on the other: the shop's own shelf, not a
    // stock banner.
    return (
      <section style={{ ...sectionSpaceStyle("hero", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}` }}>
        <div style={container(theme)}>
          <div style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", alignItems: "center" }}>
            <div>
              <Eyebrow theme={theme}>{brand}</Eyebrow>
              <h1 data-bidi="auto" className="st-hero-h1" style={{ ...h1(theme.h1.size, theme.h1.size) }}>{title}</h1>
          {priceLine}
              <p style={{ margin: "14px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 520 }}>{line}</p>
              <div style={{ marginTop: 18 }}>
                <TrustBadges theme={theme} />
              </div>
            </div>
            {withPhoto.length ? (
              <div style={{ display: "grid", gap: 14, gridTemplateColumns: withPhoto.length > 1 ? "1fr 1fr" : "1fr" }}>
                {withPhoto.slice(0, 2).map((product) => (
                  <Photo key={product.id} product={product} theme={theme} ratio="3 / 4" />
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </section>
    );
  }

  // Stacked: the words, then the shop's own picture across the content column at banner width.
  return (
    <section style={{ ...sectionSpaceStyle("hero", "clamp(56px, 8vw, 96px)"), borderBottom: `1px solid ${theme.line}` }}>
      <div style={container(theme)}>
        <Eyebrow theme={theme}>{brand}</Eyebrow>
        <h1 data-bidi="auto" className="st-hero-h1" style={{ ...h1(theme.h1.size, theme.h1.size), maxWidth: 820 }}>{title}</h1>
          {priceLine}
        <p style={{ margin: "14px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: 620 }}>{line}</p>
        <div style={{ marginTop: 18 }}>
          <TrustBadges theme={theme} />
        </div>
        {withPhoto[0] ? (
          <div style={{ marginTop: 26 }}>
            <Photo product={withPhoto[0]} theme={theme} ratio="21 / 9" maxHeight={460} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
