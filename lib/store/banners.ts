// The banners a merchant put at the top of her shop.
//
// The storefront had one picture and no way to say more: the hero is one product photo, and a merchant
// running a sale had nowhere to put it. The landing editor already has a slider section, but the shop
// page is not built from the editor's sections — it is its own composition — so the control existed on
// one screen and the shop on another.
//
// These are read from the page's own body (`options.banners`), the same place the hero's words live. A
// banner without a picture is not a banner: it would be an empty slide, and an empty slide is a broken
// page, not a design. Nothing is invented — no picture, no title, no link.

export type Banner = {
  image: string;
  title: string;
  line: string | null;
  cta: string | null;
  href: string | null;
};

export const MAX_BANNERS = 4;

const text = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** Every banner the merchant actually filled in, in the order she wrote them. */
export function readBanners(options: unknown): Banner[] {
  const raw = (options as { banners?: unknown } | null | undefined)?.banners;
  if (!Array.isArray(raw)) return [];
  const banners: Banner[] = [];
  for (const row of raw) {
    if (banners.length >= MAX_BANNERS) break;
    const item = (row ?? {}) as { image?: unknown; title?: unknown; line?: unknown; cta?: unknown; href?: unknown };
    const image = text(item.image);
    if (!image) continue;
    const title = text(item.title);
    const line = text(item.line);
    const cta = text(item.cta);
    const href = text(item.href);
    banners.push({
      image,
      title,
      line: line || null,
      // A button with no words is not a button, and a button with no place to go is a dead end: both
      // come as one pair or not at all.
      cta: cta && href ? cta : null,
      href: cta && href ? href : null,
    });
  }
  return banners;
}

/** True when the shop should render the slider instead of its single picture. */
export function hasBanners(options: unknown): boolean {
  return readBanners(options).length > 0;
}
