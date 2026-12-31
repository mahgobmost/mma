"use client";
// Photos in, at the size the page will actually serve them.
//
// The merchant's phone hands us a 4 to 8 MB file; the page needs three copies of it, all small. This
// component takes a pile of files at once — picked, dragged in, or shot with the camera — resizes each
// one in the browser, uploads the three sizes to the same bucket the editor already uses, and reports
// back the URL of every copy so the page can carry a real srcset.
//
// Two rules it follows: a file that cannot be made small enough is still reported with its real weight
// instead of being dropped in silence, and a photo is never upscaled — a 700 px picture blown up to
// 1600 px is a heavier file with no more detail in it.
import { useCallback, useRef, useState } from "react";
import { humanBytes } from "@/lib/landing/media";
import {
  ACCEPTED_IMAGES,
  IMAGE_TARGETS,
  QUALITY_LADDER,
  SHRINK_STEPS,
  fitWithin,
  rejectReason,
  shrinkWidth,
  type ImageTarget,
  type UploadedImage,
} from "@/lib/landing/optimize";

/** One file on its way through the pipeline, for the line the merchant watches. */
type Progress = { name: string; step: string; done: number; total: number };

const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif" };

function extensionOf(type: string): string {
  return EXT[type] ?? "jpg";
}

/** The best format this browser can actually encode. Safari before 14 cannot write WebP. */
async function encoderType(): Promise<string> {
  if (typeof document === "undefined") return "image/jpeg";
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", 0.8));
  return blob && blob.type === "image/webp" ? "image/webp" : "image/jpeg";
}

type Bitmap = { width: number; height: number; source: CanvasImageSource; close: () => void };

/** The picture as something drawable, whichever decoder this browser has. */
async function decode(file: File): Promise<Bitmap> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return { width: bitmap.width, height: bitmap.height, source: bitmap, close: () => bitmap.close() };
  }
  const url = URL.createObjectURL(file);
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("الصورة مش مقروءة"));
    element.src = url;
  });
  return {
    width: image.naturalWidth,
    height: image.naturalHeight,
    source: image,
    close: () => URL.revokeObjectURL(url),
  };
}

type Encoded = { blob: Blob; width: number; height: number };

function draw(bitmap: Bitmap, width: number, type: string, quality: number): Promise<Encoded | null> {
  const size = fitWithin(bitmap.width, bitmap.height, width);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext("2d");
  if (!context) return Promise.resolve(null);
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap.source, 0, 0, size.width, size.height);
  return new Promise<Encoded | null>((resolve) => {
    canvas.toBlob(
      (blob) => resolve(blob ? { blob, width: size.width, height: size.height } : null),
      type,
      quality,
    );
  });
}

/**
 * One target's file: the first quality that fits its budget wins, and a file that is still too heavy
 * after every quality is shrunk and tried again. The smallest attempt is returned when nothing fits,
 * so the caller always has something to upload and a number to show.
 */
async function encodeTarget(bitmap: Bitmap, target: ImageTarget, type: string): Promise<Encoded | null> {
  let width = Math.min(target.maxWidth, Math.max(1, bitmap.width));
  let smallest: Encoded | null = null;
  for (let step = 0; step <= SHRINK_STEPS; step += 1) {
    for (const quality of QUALITY_LADDER) {
      const out = await draw(bitmap, width, type, quality);
      if (!out) continue;
      if (out.blob.size <= target.maxBytes) return out;
      if (!smallest || out.blob.size < smallest.blob.size) smallest = out;
    }
    width = shrinkWidth(width, step + 1);
    if (!width) break;
  }
  return smallest;
}

async function upload(file: File): Promise<string> {
  const { supabase } = await import("@/lib/supabase");
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token ?? "";
  const body = new FormData();
  body.append("file", file);
  body.append("kind", "image");
  const res = await fetch("/api/landing/media", { method: "POST", headers: { authorization: `Bearer ${token}` }, body });
  const out = (await res.json()) as { ok?: boolean; url?: string; message?: string; code?: string };
  if (!res.ok || !out.ok || !out.url) throw new Error(out.message ?? out.code ?? "الرفع فشل");
  return out.url;
}

export default function ImageDrop({
  value,
  onChange,
  max = 8,
  count,
  disabled,
}: {
  value: UploadedImage[];
  onChange: (next: UploadedImage[]) => void;
  /** How many photos this page keeps. The first one is the hero, the rest are the gallery. */
  max?: number;
  /**
   * How many photos the page already holds, when the list is drawn somewhere else. Without it the
   * counter reads the batch on screen and says «0 من 12» over a page that already has five photos.
   */
  count?: number;
  disabled?: boolean;
}) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement | null>(null);
  const camera = useRef<HTMLInputElement | null>(null);

  const add = useCallback(
    (files: File[]) => {
      // One batch at a time: a second drop while the first is uploading would read a stale list and
      // replace the photos that are still landing.
      if (!files.length || progress !== null) return;
      const room = Math.max(0, max - held);
      const list = files.slice(0, room);
      const refused: string[] = [];
      if (files.length > room) refused.push(`الصفحة بتاخد ${max} صور — اتاخد أول ${room} والباقي اتشال`);
      const accepted: File[] = [];
      for (const file of list) {
        const reason = rejectReason(file);
        if (reason) refused.push(reason);
        else accepted.push(file);
      }
      setErrors(refused);
      if (!accepted.length) return;
      void run(accepted);
    },
    // `run` is defined below and only reads the props and setters of this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [max, value.length, progress],
  );

  async function run(files: File[]) {
    setProgress({ name: files[0]?.name ?? "", step: "بجهّز", done: 0, total: files.length });
    const type = await encoderType();
    const added: UploadedImage[] = [];
    const failures: string[] = [];
    for (const [index, file] of files.entries()) {
      try {
        setProgress({ name: file.name, step: "بصغّر", done: index, total: files.length });
        const bitmap = await decode(file);
        const main = await encodeTarget(bitmap, IMAGE_TARGETS[0]!, type);
        if (!main) throw new Error("مقدرتش أقرا الصورة");
        setProgress({ name: file.name, step: "بيرفع الصورة", done: index, total: files.length });
        const url = await upload(new File([main.blob], `main.${extensionOf(type)}`, { type: main.blob.type || type }));
        const variants: Record<string, string> = {};
        for (const target of IMAGE_TARGETS.slice(1)) {
          setProgress({ name: file.name, step: `بيرفع نسخة ${target.maxWidth}`, done: index, total: files.length });
          const small = await encodeTarget(bitmap, target, type);
          if (!small) continue;
          variants[target.key] = await upload(new File([small.blob], `${target.key}.${extensionOf(type)}`, { type: small.blob.type || type }));
        }
        bitmap.close();
        added.push({
          url,
          width: main.width,
          height: main.height,
          bytes: main.blob.size,
          variants,
          name: file.name,
        });
      } catch (error) {
        failures.push(`«${file.name}»: ${error instanceof Error ? error.message : "الرفع فشل"}`);
      }
    }
    setProgress(null);
    if (failures.length) setErrors((was) => [...was, ...failures]);
    if (added.length) onChange([...value, ...added]);
  }

  const held = count ?? value.length;
  const full = held >= max;

  function remove(url: string) {
    onChange(value.filter((image) => image.url !== url));
    setRemoving(null);
  }

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div
        onDragOver={(event) => {
          if (disabled) return;
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          if (disabled) return;
          event.preventDefault();
          setOver(false);
          add(Array.from(event.dataTransfer.files ?? []));
        }}
        style={{
          border: `2px dashed ${over ? "var(--accent-solid)" : "var(--border-default)"}`,
          background: over ? "var(--surface-sunken)" : "var(--surface-card)",
          borderRadius: 12,
          padding: 14,
          textAlign: "center",
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>صور المنتج</div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", marginBottom: 10 }}>
          اسحب الصور هنا، أو اختار من الجهاز، أو صوّر بالكاميرا. أول صورة هي صورة الصفحة الرئيسية.
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            disabled={disabled || full || progress !== null}
            onClick={() => picker.current?.click()}
            style={{
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 10,
              border: "none",
              background: "var(--accent-solid)",
              color: "#fff",
              font: "inherit",
              fontWeight: 700,
              cursor: full ? "not-allowed" : "pointer",
              opacity: full || disabled ? 0.55 : 1,
            }}
          >
            اختار صور
          </button>
          <button
            type="button"
            disabled={disabled || full || progress !== null}
            onClick={() => camera.current?.click()}
            style={{
              minHeight: 44,
              padding: "0 16px",
              borderRadius: 10,
              border: "1px solid var(--border-default)",
              background: "var(--surface-card)",
              color: "var(--text-primary)",
              font: "inherit",
              fontWeight: 700,
              cursor: full ? "not-allowed" : "pointer",
              opacity: full || disabled ? 0.55 : 1,
            }}
          >
            صورة بالكاميرا
          </button>
        </div>
        <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 8 }}>
          {`${held} من ${max} · كل صورة بتتصغّر لـ1600 وأقل من 200 كيلو قبل ما ترفع`}
        </div>
        <input
          ref={picker}
          type="file"
          accept={ACCEPTED_IMAGES}
          multiple
          hidden
          onChange={(event) => {
            add(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <input
          ref={camera}
          type="file"
          accept={ACCEPTED_IMAGES}
          capture="environment"
          hidden
          onChange={(event) => {
            add(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />
      </div>

      {progress ? (
        <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>
          {`${progress.name} — ${progress.step} · ${progress.done + 1} من ${progress.total}`}
        </div>
      ) : null}

      {errors.length ? (
        <div style={{ display: "grid", gap: 4 }}>
          {errors.map((error) => (
            <div key={error} style={{ fontSize: 12, color: "var(--error)" }}>{error}</div>
          ))}
        </div>
      ) : null}

      {value.length ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {value.map((image, index) => (
            <li
              key={image.url}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                border: "1px solid var(--border-hair)",
                borderRadius: 10,
                padding: 8,
                background: "var(--surface-card)",
              }}
            >
              <img
                src={image.url}
                alt={image.name}
                width={56}
                height={56}
                style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 8, flex: "0 0 auto" }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {index === 0 ? `الرئيسية · ${image.name}` : image.name}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-secondary)" }}>
                  {`${image.width}×${image.height} · ${humanBytes(image.bytes)}`}
                  {image.variants["480"] && image.variants["800"] ? " · 3 نسخ" : " · نسخة واحدة"}
                </div>
              </div>
              {removing === image.url ? (
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => remove(image.url)}
                    style={{ minHeight: 36, padding: "0 10px", borderRadius: 8, border: "none", background: "var(--error)", color: "#fff", font: "inherit", fontWeight: 700, cursor: "pointer" }}
                  >
                    اشيلها
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoving(null)}
                    style={{ minHeight: 36, padding: "0 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-primary)", font: "inherit", cursor: "pointer" }}
                  >
                    سيبها
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setRemoving(image.url)}
                  aria-label={`شيل ${image.name}`}
                  style={{ minHeight: 36, minWidth: 36, borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--surface-card)", color: "var(--text-secondary)", font: "inherit", cursor: "pointer" }}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
