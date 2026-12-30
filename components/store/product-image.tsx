// A product's picture, or a card that still looks like a product when there is none.
//
// Half the shops in the wild start with a product whose photo has not been taken yet. An empty box at
// the theme's paper colour reads as a broken page, so the placeholder carries the product's own name
// and its first letter on a tint of the theme's accent — the same 4:5 shape, so the grid never jumps
// when the photo arrives.
//
// The image's `alt` is empty wherever the name is printed right next to it: a screen reader would
// otherwise hear the same words twice, and a broken image would print its alt text beside the card's
// own title.
import type { StoreTheme } from "@/lib/store/themes";

export function ProductImage({
  src,
  name,
  theme,
  ratio = "4 / 5",
  radius,
  alt,
}: {
  src: string | null | undefined;
  name: string;
  theme: StoreTheme;
  /** The card's shape. A 4:5 card and a square thumbnail both use it. */
  ratio?: string;
  radius?: string;
  /** Set only where the picture is the content (the product page's main image). */
  alt?: string;
}) {
  const initial = (name.trim().match(/[\p{L}\p{N}]/u)?.[0] ?? "؟").toUpperCase();
  return (
    <div
      style={{
        aspectRatio: ratio,
        overflow: "hidden",
        borderRadius: radius,
        background: `color-mix(in srgb, ${theme.accent} 10%, ${theme.paper})`,
        display: "grid",
        placeItems: "center",
        position: "relative",
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="st-img-in" src={src} alt={alt ?? ""} loading="lazy" decoding="async" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", display: "block" }} />
      ) : (
        <div style={{ display: "grid", placeItems: "center", gap: 6, padding: 12, textAlign: "center" }}>
          <span
            aria-hidden="true"
            style={{
              width: 44,
              height: 44,
              borderRadius: 999,
              display: "grid",
              placeItems: "center",
              background: `color-mix(in srgb, ${theme.accent} 18%, transparent)`,
              color: theme.accent,
              fontSize: 20,
              fontWeight: 800,
            }}
          >
            {initial}
          </span>
          <span style={{ fontSize: 12, color: theme.muted, lineHeight: 1.6, maxWidth: "12ch" }}>{name}</span>
        </div>
      )}
    </div>
  );
}
