// The shop's own navigation, when the merchant has written one.
//
// A store's header and footer used to build their links from the catalogue alone (home, the groups,
// tracking, about, contact). That is a good default and a bad ceiling: a shop that wants «العروض» or
// a link to its WhatsApp cannot say so. This module is the shape of that list and nothing else — no
// database, no reader — so the header can import it without pulling the server into the browser. The
// read itself lives in lib/store/page.ts, which owns every store read.
export type StoreMenuLink = { label: string; href: string };

const MAX_LINKS = 12;

/** What the store's options say, if anything. A broken list is no list — never a half menu. */
export function readMenu(raw: unknown): StoreMenuLink[] {
  if (!Array.isArray(raw)) return [];
  const links: StoreMenuLink[] = [];
  for (const entry of raw.slice(0, MAX_LINKS)) {
    if (!entry || typeof entry !== "object") continue;
    const label = String((entry as { label?: unknown }).label ?? "").trim();
    const href = String((entry as { href?: unknown }).href ?? "").trim();
    if (!label || !href) continue;
    links.push({ label, href });
  }
  return links;
}
