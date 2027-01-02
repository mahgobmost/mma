// The store's sections, the way the merchant arranged them.
//
// The storefront used to draw its sections in a fixed order written in the component. This file is the
// contract between the editor and the shop: an array in `landing_pages.body.sections`, each entry one
// section, in the order it is drawn. Nothing here reads the database — it only decides what a stored
// array means, so the editor, the API and the shop cannot disagree about it.
//
// An empty or missing array means «the shop as it always was»: the caller falls back to the standing
// sections, so no published store changes shape the day this ships.
export type SectionKind = "offer" | "features" | "faq" | "rich" | "trust";

export type StorePageSection = {
  /** Stable inside one page; the editor keys its rows on it. */
  id: string;
  kind: SectionKind;
  /** The heading over the block. Empty means the block's own standing heading. */
  title?: string;
  /** A paragraph of the merchant's own words. For `offer` it is the banner line. */
  body?: string;
  /** One image, as a URL. Used by `rich`; the other kinds draw from the store's own data. */
  image?: string;
  /** وصف الصورة اللي التاجر كتبه — اللي بيتطبع في `alt`. */
  imageAlt?: string;
  /** «الصورة دي زخرفة»: `alt=""` بقرار، مش بالسكوت. */
  imageDecorative?: boolean;
  /** False hides the section without deleting it. Missing means visible. */
  visible?: boolean;
};

export const SECTION_KINDS: SectionKind[] = ["offer", "features", "faq", "rich", "trust"];

export function isSectionKind(value: string): value is SectionKind {
  return (SECTION_KINDS as string[]).includes(value);
}

/** What the editor calls each kind. The stored value never changes; only the label does. */
export const SECTION_LABELS: Record<SectionKind, string> = {
  offer: "بانر عرض",
  features: "ليه تشتري من هنا",
  faq: "أسئلة بتتكرر",
  rich: "نص وصورة",
  // شريط الثقة: أربع خلايا مسطّرة بأرقام المتجر نفسه (الدفع عند الاستلام · المحافظات · الاسترجاع · من غير حساب).
  trust: "شريط الثقة",
};

/** A section the merchant can add more than once, and how many of each is sensible. */
export const SECTION_LIMITS: Record<SectionKind, number> = { offer: 1, features: 1, faq: 1, rich: 8, trust: 1 };

const MAX_SECTIONS = 16;
const MAX_TEXT = 2000;

function text(value: unknown, limit = MAX_TEXT): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, limit) : undefined;
}

/**
 * Read whatever is stored into sections the shop can draw.
 *
 * Unknown kinds are dropped rather than guessed at: a section from a future version of the editor
 * must not be drawn as something else. Order is preserved, ids are made unique, and the list is
 * capped so a corrupted row cannot ask the shop to render a thousand blocks.
 */
export function readSections(raw: unknown): StorePageSection[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: StorePageSection[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const kind = typeof row.kind === "string" ? row.kind.trim() : "";
    if (!isSectionKind(kind)) continue;
    const id = text(row.id, 60) ?? `${kind}-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      kind,
      title: text(row.title, 120),
      body: text(row.body),
      image: text(row.image, 500),
      imageAlt: text(row.imageAlt, 200),
      imageDecorative: row.imageDecorative === true,
      visible: row.visible === false ? false : true,
    });
    if (out.length >= MAX_SECTIONS) break;
  }
  return out;
}

/** The sections a shopper sees, in order. Hidden ones are kept in the row, skipped here. */
export function visibleSections(sections: StorePageSection[]): StorePageSection[] {
  return sections.filter((section) => section.visible !== false);
}
