// The opening screen of a store, in the composition its theme asks for.
//
// A hero is the one screen a shopper uses to decide whether this shop is the thing they were told
// about. Five themes that differ only in colour are one theme, and a hero that is a headline on an
// empty half of the screen reads as an unfinished page — so every composition here puts a real
// product photo next to the words, and the photo is always one the store already holds. No picture
// is ever borrowed, generated or stand-in.
import type { StoreTheme } from "../../lib/store/themes";
import { sectionPad } from "../../lib/store/themes";
import { Eyebrow, TrustBadges } from "./shell";

export type HeroProduct = { id: string; name: string; image_url: string | null };

type HeroProps = {
  brand: string;
  headline: string | null;
  theme: StoreTheme;
  products: HeroProduct[];
  /** What the store can promise, in one line, from its own numbers. */
  line: string;
};

const container = (theme: StoreTheme) => ({ maxWidth: theme.maxWidth, margin: "0 auto", padding: `0 ${theme.gutter}px`, boxSizing: "border-box" as const });

function Photo({ product, theme, ratio, maxHeight }: { product: HeroProduct; theme: StoreTheme; ratio: string; maxHeight?: number }) {
  return (
    <div style={{ borderRadius: theme.radius, overflow: "hidden", border: `1px solid ${theme.line}`, background: theme.card, aspectRatio: ratio, maxHeight, boxShadow: theme.shadow }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={product.image_url ?? ""} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
    </div>
  );
}

export function StoreHero({ brand, headline, theme, products, line }: HeroProps) {
  const title = headline ?? brand;
  const withPhoto = products.filter((product) => Boolean(product.image_url));
  const h1 = (size: number, max: number) => ({
    fontSize: `clamp(26px, 5.6vw, ${Math.min(size, max)}px)`,
    lineHeight: theme.h1.line,
    fontWeight: theme.h1.weight,
    letterSpacing: theme.h1.letter,
    margin: "10px 0 0",
  });

  if (theme.hero === "band") {
    // Full-bleed: the band runs edge to edge, and only its words and picture sit in the content
    // column. An inset band floating in the middle with white strips beside it reads as a mistake.
    return (
      <section style={{ background: theme.ink, color: theme.accentInk }}>
        <div style={{ ...container(theme), paddingTop: sectionPad(), paddingBottom: sectionPad() }}>
          <div style={{ display: "grid", gap: 28, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 340px), 1fr))", alignItems: "center" }}>
            <div>
              <span style={{ fontSize: theme.label.size, fontWeight: theme.label.weight, letterSpacing: theme.label.letter, color: theme.accentInk, opacity: 0.7 }}>{brand}</span>
              <h1 style={{ ...h1(Math.round(theme.h1.size * 1.12), 72), color: theme.accentInk, maxWidth: 760 }}>{title}</h1>
              <p style={{ margin: "16px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.accentInk, opacity: 0.85, maxWidth: 620 }}>{line}</p>
              <div style={{ marginTop: 20 }}>
                <TrustBadges theme={theme} />
              </div>
            </div>
            {withPhoto[0] ? <Photo product={withPhoto[0]} theme={theme} ratio="4 / 3" /> : null}
          </div>
        </div>
      </section>
    );
  }

  if (theme.hero === "split" || theme.hero === "reverse") {
    // The same two columns twice, deliberately mirrored: Dawn leads with the words and lets the
    // picture follow them, Craft leads with a big picture and keeps its words short.
    const reverse = theme.hero === "reverse";
    const words = (
      <div style={reverse ? { background: theme.card, border: `1px solid ${theme.line}`, borderRadius: theme.radius, padding: "clamp(20px, 3vw, 34px)", boxShadow: theme.shadow } : undefined}>
        <Eyebrow theme={theme}>{brand}</Eyebrow>
        <h1 style={{ ...h1(theme.h1.size, 52), maxWidth: reverse ? 420 : 760 }}>{title}</h1>
        <p style={{ margin: "14px 0 0", fontSize: theme.body.size, lineHeight: theme.body.line, color: theme.muted, maxWidth: reverse ? 420 : 560 }}>{line}</p>
        <div style={{ marginTop: 18 }}>
          <TrustBadges theme={theme} />
        </div>
      </div>
    );
    const photo = withPhoto[0] ? <Photo product={withPhoto[0]} theme={theme} ratio={reverse ? "4 / 5" : "4 / 3"} maxHeight={reverse ? 520 : 420} /> : null;
    return (
      <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
        <div style={container(theme)}>
          <div
            style={{
              display: "grid",
              gap: reverse ? 36 : 24,
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
              alignItems: "center",
            }}
          >
            {reverse ? photo : words}
            {reverse ? words : photo}
          </div>
        </div>
      </section>
    );
  }

  if (theme.hero === "mosaic") {
    // Words on one side, two real product photos stacked on the other: the shop's own shelf, not a
    // stock banner.
    return (
      <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
        <div style={container(theme)}>
          <div style={{ display: "grid", gap: 24, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", alignItems: "center" }}>
            <div>
              <Eyebrow theme={theme}>{brand}</Eyebrow>
              <h1 style={{ ...h1(theme.h1.size, 46) }}>{title}</h1>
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
    <section style={{ padding: sectionPad(), borderBottom: `1px solid ${theme.line}` }}>
      <div style={container(theme)}>
        <Eyebrow theme={theme}>{brand}</Eyebrow>
        <h1 style={{ ...h1(theme.h1.size, 52), maxWidth: 820 }}>{title}</h1>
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
