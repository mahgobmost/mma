// The shape of a merchant's ad pixels and the two ids a page may load.
//
// Plain data and two patterns: nothing here reads a database, so both the server pages and the
// component that injects the script can share it without dragging the service-key reader into the
// browser bundle.
export type Pixels = { meta?: string; tiktok?: string; gtag?: string; gtm?: string };

const META = /^\d{15,16}$/;
const TIKTOK = /^[A-Z0-9]{20}$/;
// Google's two ids. A measurement id starts `G-` and a tag manager container starts `GTM-`; the rest is
// upper-case letters and digits. A merchant pasting a GA4 property number instead of the id is told,
// rather than quietly measuring nothing.
const GTAG = /^G-[A-Z0-9]{6,10}$/;
const GTM = /^GTM-[A-Z0-9]{5,8}$/;

export function isValidMetaPixel(value: string): boolean {
  return META.test(value.trim());
}

export function isValidTikTokPixel(value: string): boolean {
  return TIKTOK.test(value.trim());
}

export function isValidGtag(value: string): boolean {
  return GTAG.test(value.trim().toUpperCase());
}

export function isValidGtm(value: string): boolean {
  return GTM.test(value.trim().toUpperCase());
}

/** The ids that survive validation; an id that does not match its provider is dropped, not guessed. */
export function cleanPixels(raw: Pixels | null | undefined): Pixels {
  const meta = typeof raw?.meta === "string" && isValidMetaPixel(raw.meta) ? raw.meta.trim() : "";
  const tiktok = typeof raw?.tiktok === "string" && isValidTikTokPixel(raw.tiktok) ? raw.tiktok.trim() : "";
  const gtag = typeof raw?.gtag === "string" && isValidGtag(raw.gtag) ? raw.gtag.trim().toUpperCase() : "";
  const gtm = typeof raw?.gtm === "string" && isValidGtm(raw.gtm) ? raw.gtm.trim().toUpperCase() : "";
  return { meta: meta || undefined, tiktok: tiktok || undefined, gtag: gtag || undefined, gtm: gtm || undefined };
}
