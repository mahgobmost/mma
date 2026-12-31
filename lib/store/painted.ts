// What the shop is actually painting, read from the page it sent back.
//
// A colour can appear in a page three ways and only one of them paints: inside the JSON payload the app
// hydrates from, inside a comment, and inside the CSS variable the storefront draws with. Searching the
// whole page for the hex counts all three, which is how a merchant was told «باينة على المتجر» while
// twenty-two elements rendered another colour. This reads the variable, and nothing else.
const ACCENT = /--st-accent\s*:\s*(#[0-9a-fA-F]{3,8})/;
const ACCENT_PLAIN = /--accent\s*:\s*(#[0-9a-fA-F]{3,8})/;

/** The accent the storefront paints with, lower case, or null when the page carries none. */
export function paintedAccent(html: string): string | null {
  const found = ACCENT.exec(html) ?? ACCENT_PLAIN.exec(html);
  return found?.[1] ? found[1].toLowerCase() : null;
}

/** True when the accent the merchant saved is the one the page paints. */
export function accentIsPainted(html: string, saved: string | null | undefined): boolean {
  const wanted = String(saved ?? "").trim().toLowerCase();
  if (!wanted) return false;
  return paintedAccent(html) === wanted;
}
