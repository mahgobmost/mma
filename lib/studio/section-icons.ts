// The square beside a section's name in the editor's rails: 32×32, radius 8, the section's group
// colour, one white glyph inside.
//
// Why this file exists: the catalogue carries an emoji per section, and an emoji is drawn by the
// operating system — its colours, its weight and its size are not ours, so twelve of them in a column
// read as twelve different pictures rather than one system. The reference editor uses one flat square
// per group with a single-colour glyph, which is what this maps a section to.
//
// The colours are the ten the reference states, grouped the way the catalogue already groups sections:
// texts blue, images slate, commerce red, other green. The glyph is presentation only — it is not data
// the renderer reads, so it lives here and not in `lib/landing/section-meta`.
//
// It imports the catalogue for its groups only; nothing here invents a section.

export type SectionIcon = { glyph: string; color: string };

/** The reference editor's ten square colours. */
export const ICON_COLORS = {
  text: "#3B82F6",
  images: "#374151",
  commerce: "#DC2626",
  other: "#50CD89",
  faq: "#F59C00",
  banners: "#A855F7",
  blog: "#0EA5E9",
} as const;

const BY_GROUP: Record<string, string> = {
  texts: ICON_COLORS.text,
  images: ICON_COLORS.images,
  commerce: ICON_COLORS.commerce,
  other: ICON_COLORS.other,
};

// A glyph per section. Monochrome symbols only: a glyph that carries its own colour (an emoji) would
// paint over the square and undo the one thing this file is for.
const GLYPHS: Record<string, string> = {
  header: "▤",
  footer: "▥",
  hero: "◧",
  offer: "٪",
  video: "▸",
  features: "✦",
  box: "▢",
  specs: "≡",
  proof: "★",
  trust: "✓",
  order: "⛬",
  faq: "؟",
  upsell: "＋",
  compare: "⇄",
  policy: "▦",
};

/**
 * The square for a section: its colour from the catalogue group, its glyph from the table above, and
 * the section's own first letter when the table has not learned it yet — a new section shows a square
 * with a letter in it, never an empty hole or an emoji.
 */
export function sectionIcon(key: string, group: string | undefined, label = ""): SectionIcon {
  const color = BY_GROUP[group ?? ""] ?? ICON_COLORS.other;
  const glyph = GLYPHS[key] ?? (label.trim()[0] || "•");
  return { glyph, color };
}
