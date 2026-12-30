// What the shop opens with: one picture, or one short film.
//
// The hero used to be a carousel of product photos. A shopper on a phone swipes past a carousel before
// it has turned once, so it was a slideshow nobody watched. What the reference shop does — and what
// this reads — is one piece of media that moves on its own: a looping muted video when the merchant has
// one, and otherwise a single still with a slow internal zoom. No slides, no arrows, no dots.
//
// The merchant sets it from her page options:
//   options.hero = { video?: "https://…mp4", image?: "https://…jpg", motion?: true }
// A missing `motion` means on; `motion: false` freezes the picture. Nothing here invents media: with no
// image and no video the hero falls back to the shop's own first product photo, and with none of those
// the plain band renders instead.

export type StoreHeroMedia = {
  video: string | null;
  image: string | null;
  /** Whether the picture may move on its own. A visitor's reduced-motion setting always wins over it. */
  motion: boolean;
};

const URL_KEYS = ["video", "image"] as const;

function url(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Only what a browser can actually fetch: an absolute http(s) URL or a site-relative path.
  if (!/^(https?:\/\/|\/)/i.test(trimmed)) return null;
  return trimmed;
}

/** The hero the merchant wrote, or null when she wrote none. */
export function readHero(raw: unknown): StoreHeroMedia | null {
  if (!raw || typeof raw !== "object") return null;
  const entry = raw as Record<string, unknown>;
  const video = url(entry.video);
  const image = url(entry.image);
  if (!video && !image) return null;
  const motion = entry.motion === false ? false : true;
  return { video, image, motion };
}

/** What the shop falls back to: its own first product photo, which is real and already loaded. */
export function fallbackHero(images: Array<string | null | undefined>): StoreHeroMedia | null {
  const first = images.map(url).find((item): item is string => Boolean(item));
  return first ? { video: null, image: first, motion: true } : null;
}

/** True when the merchant asked for a video and the browser is allowed to fetch it. */
export function heroKind(media: StoreHeroMedia): "video" | "image" | "none" {
  if (media.video) return "video";
  if (media.image) return "image";
  return "none";
}

export const HERO_KEYS = URL_KEYS;
