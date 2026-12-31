// Turning one phone photo into the three files a landing page actually serves.
//
// Why the browser and not the server: nothing in the platform resizes an uploaded file. A 6 MB camera
// photo goes into the bucket as 6 MB and comes back to the customer as 6 MB, on a phone, on 4G — and
// the free storage quota is spent three times over on files no screen ever shows at full size. The
// resize happens here, before the upload, so those bytes never leave the merchant's device at all.
//
// The numbers below are targets, not promises: a photo that cannot reach them at the lowest quality is
// shrunk again rather than uploaded as it is, and the merchant is told what each file came out at.

export type ImageTarget = {
  /** The width this file is for, and the key the page's own srcset reads it by. */
  key: "480" | "800" | "1600";
  maxWidth: number;
  /** What the file may weigh. The page's budget, not the platform's upload ceiling. */
  maxBytes: number;
};

export const IMAGE_TARGETS: ImageTarget[] = [
  { key: "1600", maxWidth: 1600, maxBytes: 200 * 1024 },
  { key: "800", maxWidth: 800, maxBytes: 90 * 1024 },
  { key: "480", maxWidth: 480, maxBytes: 45 * 1024 },
];

/** Tried in order: the first quality that fits the target's byte budget is the one that is kept. */
export const QUALITY_LADDER = [0.82, 0.72, 0.62, 0.52, 0.42];

/** How many times a file that is still too heavy is shrunk before its smallest form is accepted. */
export const SHRINK_STEPS = 3;

/** Each shrink takes 15% off the width, so three steps cost about half the pixels. */
export const SHRINK_FACTOR = 0.85;

/** The largest file a phone may hand us, before any resizing: the upload route's own ceiling. */
export const MAX_SOURCE_BYTES = 8 * 1024 * 1024;

/** What the picker offers. A GIF is left out on purpose: it would be flattened to a still frame. */
export const ACCEPTED_IMAGES = "image/jpeg,image/png,image/webp,image/avif";

/**
 * The URL of every smaller copy of one image, keyed by the width it was made for. It travels with the
 * page's facts so the renderer can build a srcset without asking the storage bucket what exists.
 */
export type ImageVariants = Record<string, { "480"?: string; "800"?: string }>;

/** One photo the merchant added, after it was resized and uploaded. */
export type UploadedImage = {
  /** The 1600 file: the page's own `img src`. */
  url: string;
  width: number;
  height: number;
  /** What the main file weighs, for the line the merchant reads. */
  bytes: number;
  variants: Record<string, string>;
  /** The name on the merchant's device, so a list of five photos is not five identical rows. */
  name: string;
};

/**
 * The size a photo is drawn at: never wider than the target, and never upscaled — a 700 px photo
 * blown up to 1600 px is a bigger file with no more detail in it.
 */
export function fitWithin(width: number, height: number, maxWidth: number): { width: number; height: number } {
  const w = Number.isFinite(width) && width > 0 ? width : maxWidth;
  const h = Number.isFinite(height) && height > 0 ? height : maxWidth * 0.75;
  if (w <= maxWidth) return { width: Math.round(w), height: Math.max(1, Math.round(h)) };
  const ratio = maxWidth / w;
  return { width: Math.round(maxWidth), height: Math.max(1, Math.round(h * ratio)) };
}

/** The next width to try when a file is still over its budget, or 0 when the steps are used up. */
export function shrinkWidth(width: number, step: number): number {
  if (step > SHRINK_STEPS) return 0;
  const next = Math.round(width * SHRINK_FACTOR);
  return next >= 120 ? next : 0;
}

/** The srcset a page prints for one image, or "" when it has no smaller copies. */
export function srcSetFor(url: string, variants: Record<string, string> | undefined): string {
  if (!variants) return "";
  const parts: string[] = [];
  const small = variants["480"];
  const medium = variants["800"];
  if (small) parts.push(`${small} 480w`);
  if (medium) parts.push(`${medium} 800w`);
  if (!parts.length) return "";
  parts.push(`${url} 1600w`);
  return parts.join(", ");
}

/** Does this list of files hold anything the picker should not have let through? */
export function rejectReason(file: { name: string; type: string; size: number }): string | null {
  const type = (file.type || "").toLowerCase();
  const byName = /\.(jpe?g|png|webp|avif)$/i.test(file.name || "");
  if (!type.startsWith("image/") && !byName) return `«${file.name}» مش صورة — المسموح صور JPG وPNG وWebP وAVIF`;
  if (type === "image/gif" || /\.gif$/i.test(file.name || "")) return `«${file.name}» صورة متحركة — هتتحول صورة ثابتة، فاختار صورة تانية`;
  if (file.size > MAX_SOURCE_BYTES) return `«${file.name}» أكبر من 8 ميجا — صغّرها من الموبايل الأول`;
  return null;
}
