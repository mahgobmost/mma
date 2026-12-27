// What the editor accepts as media, in one place, for both the browser and the upload route.
//
// The limits live here so a phone that refuses a file and a server that refuses it say the same
// thing. Nothing here imports a server module: the editor bundle imports this file.

export const MEDIA_LIMITS = {
  /** A phone photo straight off the camera is usually 2–6 MB. */
  image: 8 * 1024 * 1024,
  /** A few seconds of 1080p video from a phone sits between 10 and 40 MB. */
  video: 50 * 1024 * 1024,
} as const;

export type MediaKind = "image" | "video";

/** Extension per accepted mime type. A mime the browser did not fill in is matched by name instead. */
export const MEDIA_TYPES: Record<string, { kind: MediaKind; ext: string }> = {
  "image/jpeg": { kind: "image", ext: "jpg" },
  "image/png": { kind: "image", ext: "png" },
  "image/webp": { kind: "image", ext: "webp" },
  "image/avif": { kind: "image", ext: "avif" },
  "image/gif": { kind: "image", ext: "gif" },
  "video/mp4": { kind: "video", ext: "mp4" },
  "video/webm": { kind: "video", ext: "webm" },
  "video/quicktime": { kind: "video", ext: "mov" },
};

const EXT_KIND: Record<string, { kind: MediaKind; mime: string }> = {
  jpg: { kind: "image", mime: "image/jpeg" },
  jpeg: { kind: "image", mime: "image/jpeg" },
  png: { kind: "image", mime: "image/png" },
  webp: { kind: "image", mime: "image/webp" },
  avif: { kind: "image", mime: "image/avif" },
  gif: { kind: "image", mime: "image/gif" },
  mp4: { kind: "video", mime: "video/mp4" },
  m4v: { kind: "video", mime: "video/mp4" },
  webm: { kind: "video", mime: "video/webm" },
  mov: { kind: "video", mime: "video/quicktime" },
};

export function humanBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} كيلو`;
  return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} ميجا`;
}

/** The kind of a file the browser handed us, from its mime type or, failing that, its name. */
export function kindOfFile(file: { type?: string; name?: string }): MediaKind | null {
  const byMime = MEDIA_TYPES[(file.type ?? "").toLowerCase()];
  if (byMime) return byMime.kind;
  const ext = (file.name ?? "").split(".").pop()?.toLowerCase() ?? "";
  return EXT_KIND[ext]?.kind ?? null;
}

/** The kind of an uploaded file, from its stored path. */
export function kindOfPath(path: string): MediaKind | null {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return EXT_KIND[ext]?.kind ?? null;
}

export type MediaCheck =
  | { ok: true; kind: MediaKind; mime: string; ext: string; limit: number }
  | { ok: false; code: "empty_file" | "bad_type" | "too_large"; message: string };

/**
 * Whether a file may be uploaded, with the Arabic line the merchant reads when it may not.
 * `wanted` narrows a field: a video field does not take a photo, even a small one.
 */
export function checkMedia(
  file: { type?: string; name?: string; size?: number },
  wanted: MediaKind | "both" = "both",
): MediaCheck {
  const size = Number(file.size ?? 0);
  if (!(size > 0)) return { ok: false, code: "empty_file", message: "الملف فاضي — اختار ملف تاني" };
  const mime = (file.type ?? "").toLowerCase();
  const ext = (file.name ?? "").split(".").pop()?.toLowerCase() ?? "";
  const typed = MEDIA_TYPES[mime];
  const byExt = EXT_KIND[ext];
  const kind = typed?.kind ?? byExt?.kind ?? null;
  if (!kind) {
    return {
      ok: false,
      code: "bad_type",
      message:
        wanted === "video"
          ? "الفيديو لازم mp4 أو webm أو mov"
          : wanted === "image"
            ? "الصورة لازم jpg أو png أو webp أو avif"
            : "الملف لازم صورة (jpg/png/webp/avif) أو فيديو (mp4/webm/mov)",
    };
  }
  if (wanted !== "both" && kind !== wanted) {
    return {
      ok: false,
      code: "bad_type",
      message: wanted === "video" ? "الخانة دي للفيديو بس" : "الخانة دي للصور بس",
    };
  }
  const limit = MEDIA_LIMITS[kind];
  if (size > limit) {
    return {
      ok: false,
      code: "too_large",
      message: `${kind === "video" ? "الفيديو" : "الصورة"} ${humanBytes(size)} — الحد ${humanBytes(limit)}. صغّر الملف أو ارفعه من مكان تاني.`,
    };
  }
  return {
    ok: true,
    kind,
    mime: typed ? mime : (byExt?.mime ?? mime),
    ext: typed?.ext ?? ext,
    limit,
  };
}

/** A field whose value is a media URL: the image/video controls in a section's drawer. */
export function mediaKindOfField(field: { key: string; type: string; media?: MediaKind }): MediaKind | "both" | null {
  if (field.media) return field.media;
  if (field.type !== "text") return null;
  const key = field.key.toLowerCase();
  if (/video/.test(key) && !/layout|autoplay|muted|loop|controls/.test(key)) return "video";
  if (/image|images|photo|poster|gallery|logo|cover|avatar|img|picture/.test(key)) return "image";
  return null;
}
