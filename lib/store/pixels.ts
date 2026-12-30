// The shape of a merchant's ad pixels and the two ids a page may load.
//
// Plain data and two patterns: nothing here reads a database, so both the server pages and the
// component that injects the script can share it without dragging the service-key reader into the
// browser bundle.
export type Pixels = { meta?: string; tiktok?: string };

const META = /^\d{15,16}$/;
const TIKTOK = /^[A-Z0-9]{20}$/;

export function isValidMetaPixel(value: string): boolean {
  return META.test(value.trim());
}

export function isValidTikTokPixel(value: string): boolean {
  return TIKTOK.test(value.trim());
}

/** The ids that survive validation; an id that does not match its provider is dropped, not guessed. */
export function cleanPixels(raw: Pixels | null | undefined): Pixels {
  const meta = typeof raw?.meta === "string" && isValidMetaPixel(raw.meta) ? raw.meta.trim() : "";
  const tiktok = typeof raw?.tiktok === "string" && isValidTikTokPixel(raw.tiktok) ? raw.tiktok.trim() : "";
  return { meta: meta || undefined, tiktok: tiktok || undefined };
}
