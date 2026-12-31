// The shop's type scale and frames, in one place.
//
// The storefront wrote its sizes where it used them: `h1{font-size:30px}` here, `font-size:19px` in a
// phone rule there, a price at 12px beside body text at 16. A shop assembled that way reads as
// assembled — the merchant's words in a size nobody chose. One scale, one set of frames, and the
// renderer reads them instead of writing its own.
//
// Every value below is a token, never a colour: the paint comes from the theme (`--st-ink`,
// `--st-accent`, …), so a shop that changes its palette does not keep a stray hex from here.

export type TypeStep = { size: number; line: number; weight: number; tracking: string };

/**
 * The scale. Arabic needs more line than Latin (1.75 on body, not 1.5): the script has descenders and
 * ascenders that a tight line closes up. Tracking is negative on the large sizes only — tightening
 * Arabic text everywhere breaks the joins between letters.
 */
export const TYPE_SCALE: Record<"display" | "h1" | "h2" | "h3" | "body" | "small" | "price", TypeStep> = {
  display: { size: 44, line: 1.05, weight: 800, tracking: "-0.02em" },
  h1: { size: 34, line: 1.15, weight: 700, tracking: "-0.02em" },
  h2: { size: 26, line: 1.25, weight: 700, tracking: "0" },
  h3: { size: 20, line: 1.35, weight: 600, tracking: "0" },
  body: { size: 16, line: 1.75, weight: 400, tracking: "0" },
  small: { size: 14, line: 1.6, weight: 400, tracking: "0" },
  price: { size: 20, line: 1.2, weight: 700, tracking: "0" },
};

/** Depth, not thickness: a hairline border, a soft shadow, and a card that lifts when it is touched. */
export const FRAMES = {
  cardRadius: 20,
  cardBorder: 1,
  cardShadow: "0 1px 2px rgba(0,0,0,.04), 0 8px 24px -12px rgba(0,0,0,.12)",
  cardShadowHover: "0 2px 4px rgba(0,0,0,.05), 0 16px 32px -14px rgba(0,0,0,.18)",
  cardLift: -2,
  mediaRadius: 14,
  chipRadius: 999,
  chipPadY: 6,
  chipPadX: 12,
  chipSize: 12,
  chipWeight: 600,
  hoverMs: 180,
  hoverEase: "cubic-bezier(.2,.8,.2,1)",
  hairline: 8,
} as const;

/** The fonts the repo carries in `public/fonts`, served from our own origin. */
export const FONT_STACK = `"IBM Plex Sans Arabic", Inter, system-ui, "Segoe UI", Tahoma, sans-serif`;

/**
 * Self-hosted faces. The storefront loaded these from a font CDN, which is a third party in the
 * critical path of every shop and a request the merchant's customer pays for. `unicode-range` keeps the
 * browser from downloading the Latin files for an Arabic page and the other way round.
 */
export function fontFacesCss(): string {
  const faces: string[] = [];
  for (const weight of [400, 500, 600, 700]) {
    faces.push(
      `@font-face{font-family:"IBM Plex Sans Arabic";font-style:normal;font-weight:${weight};font-display:swap;src:url(/fonts/plex-arabic-arabic-${weight}.woff2) format("woff2");unicode-range:U+0600-06FF,U+0750-077F,U+08A0-08FF,U+FB50-FDFF,U+FE70-FEFF,U+200C-200E,U+2010-2011,U+204F,U+2E41}`,
      `@font-face{font-family:"IBM Plex Sans Arabic";font-style:normal;font-weight:${weight};font-display:swap;src:url(/fonts/plex-arabic-latin-${weight}.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}`,
    );
  }
  faces.push(
    `@font-face{font-family:Inter;font-style:normal;font-weight:400 700;font-display:swap;src:url(/fonts/inter-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}`,
  );
  return faces.join("");
}

/**
 * The rules that put the scale and the frames on a shop. Appended after the renderer's own stylesheet,
 * so it wins where the two disagree, and it reads the theme's paint rather than naming a colour.
 */
export function designTokensCss(shopFamily?: string): string {
  // The shop's own face first when it has one, then the pair the repo carries. A merchant who picked a
  // face keeps it; a shop that never picked one gets the pair instead of the browser's default.
  const stack = shopFamily ? `${shopFamily}, ${FONT_STACK}` : FONT_STACK;
  const step = (name: keyof typeof TYPE_SCALE) => {
    const t = TYPE_SCALE[name];
    return `font-size:${t.size}px;line-height:${t.line};font-weight:${t.weight};letter-spacing:${t.tracking}`;
  };
  return [
    `:root{--st-ink:var(--ink);--st-paper:var(--bg);--st-accent:var(--accent);--st-line:color-mix(in srgb, var(--ink) ${FRAMES.hairline}%, transparent);--st-card:var(--bg);--st-radius:${FRAMES.cardRadius}px;--st-media-radius:${FRAMES.mediaRadius}px;--st-shadow:${FRAMES.cardShadow};--st-shadow-hover:${FRAMES.cardShadowHover};--st-ease:${FRAMES.hoverEase}}`,
    `html,body{font-family:${stack};font-variant-numeric:tabular-nums}`,
    `body{${step("body")}}`,
    `h1,.hero h1,.hero-full .hero-copy h1{${step("h1")}}`,
    `.hero-big h1,.display{${step("display")}}`,
    `h2{${step("h2")}}`,
    `h3,strong{${step("h3")}}`,
    `.small,small,.note{${step("small")}}`,
    `.price .now,.price,.card .price{${step("price")};font-variant-numeric:tabular-nums}`,
    `.card,.pricecard,.upcard{background:var(--st-card);border:${FRAMES.cardBorder}px solid var(--st-line);border-radius:var(--st-radius);box-shadow:var(--st-shadow);transition:transform ${FRAMES.hoverMs}ms var(--st-ease),box-shadow ${FRAMES.hoverMs}ms var(--st-ease)}`,
    `@media (hover:hover){.card:hover,.pricecard:hover,.upcard:hover{transform:translateY(${FRAMES.cardLift}px);box-shadow:var(--st-shadow-hover)}}`,
    `.card:active,.pricecard:active{transform:translateY(0)}`,
    `.card img,.card .media{border-radius:var(--st-media-radius);background:var(--st-paper)}`,
    `.badge,.chip,.off,.rating{border-radius:${FRAMES.chipRadius}px;padding:${FRAMES.chipPadY}px ${FRAMES.chipPadX}px;font-size:${FRAMES.chipSize}px;font-weight:${FRAMES.chipWeight};background:color-mix(in srgb, var(--st-accent) 10%, transparent)}`,
    `footer,.footer{border-top:1px solid var(--st-line);background:transparent}`,
  ].join("\n");
}
