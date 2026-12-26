// Every face Google Fonts publishes, read from its own catalogue rather than typed in by hand.
//
// The list is what the picker offers. What a page loads is still exactly one face: the one the
// merchant chose. Arabic-capable faces come first, because the pages are Arabic and a face that
// cannot draw the words is not a choice — the catalogue itself is a flat dump with duplicates.
import catalog from "./fonts.json";

export type CatalogFont = {
  family: string;
  category: string;
  weights: number[];
  arabic: boolean;
};

export const FONT_CATALOG = catalog as CatalogFont[];

/** A stable id for a family: the same name always gives the same key, so a stored page keeps its face. */
export function fontKey(family: string): string {
  return family.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// The page asks for the four weights it actually draws with, not all nine a family may publish:
// every extra weight is another file the reader's phone downloads before it sees the price.
const PAGE_WEIGHTS = [400, 600, 700, 800];

/** The Google Fonts request for one face, limited to the weights the page uses. */
export function fontHref(font: CatalogFont): string {
  const family = font.family.replace(/ /g, "+");
  const wanted = PAGE_WEIGHTS.filter((weight) => font.weights.includes(weight));
  const weights = wanted.length ? wanted : [font.weights[0] ?? 400];
  return weights.length > 1 ? `family=${family}:wght@${weights.join(";")}` : `family=${family}`;
}

// The short keys the presets and the shipped templates were written with. They must keep pointing at
// the same face after the catalogue arrived, or every stored page would silently change its font.
const ALIASES: Record<string, string> = {
  plex: "IBM Plex Sans Arabic",
  kufi: "Noto Kufi Arabic",
  readex: "Readex Pro",
  naskh: "Noto Naskh Arabic",
  messiri: "El Messiri",
  baloo: "Baloo Bhaijaan 2",
  reemkufi: "Reem Kufi",
  arefruqaa: "Aref Ruqaa",
  dmsans: "DM Sans",
  grotesk: "Space Grotesk",
  notosansar: "Noto Sans Arabic",
};

export function fontByKey(key: string): CatalogFont | undefined {
  const direct = FONT_CATALOG.find((font) => fontKey(font.family) === key);
  if (direct) return direct;
  const aliased = ALIASES[key];
  return aliased ? FONT_CATALOG.find((font) => font.family === aliased) : undefined;
}

export const FONT_COUNT = FONT_CATALOG.length;
export const ARABIC_FONT_COUNT = FONT_CATALOG.filter((font) => font.arabic).length;
