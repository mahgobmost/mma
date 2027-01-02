// A product's picture, or a card that still looks like a product when there is none.
//
// Half the shops in the wild start with a product whose photo has not been taken yet. An empty box at
// the theme's paper colour reads as a broken page, so the placeholder carries the product's first letter
// on a tint of the theme's accent — the same 4:5 shape, so the grid never jumps when the photo arrives.
//
// The letter and nothing else: the card prints the product's name under the picture, so a placeholder that
// also printed it showed the same words twice, once inside the frame and once below it.
//
// The image's `alt` is empty wherever the name is printed right next to it: a screen reader would
// otherwise hear the same words twice, and a broken image would print its alt text beside the card's
// own title.
import type { StoreTheme } from "@/lib/store/themes";

/** عروض النسخ المعروفة: الكارت الصغير ٣٩٠، والمتوسط ٨٠٠، والأصل أقصى عرض بيرفعه الرفع. */
const KNOWN_WIDTHS = { small: 390, medium: 800, full: 1600 } as const;

/**
 * `srcSet` من النسخ اللي موجودة فعلًا — مش من تخمين.
 *
 * العيب المقيس: كل صورة منتج بتنزل ١٢٥٤px وبتتعرض في سلوت ٥٦–١٩٠px. النسخ بتتولد في المتصفح وقت
 * الرفع (٣٩٠ · ٨٠٠ · الأصل)، والدالة دي بتضم اللي موجود بس؛ النسخة الغايبة مابتدخلش القايمة عشان
 * المتصفح مايطلبش رابط ٤٠٤.
 */
export function imageSrcSet(src: string | null | undefined, src390?: string | null, src800?: string | null): string | undefined {
  const full = (src ?? "").trim();
  if (!full) return undefined;
  const entries: string[] = [];
  if (src390) entries.push(`${src390} ${KNOWN_WIDTHS.small}w`);
  if (src800) entries.push(`${src800} ${KNOWN_WIDTHS.medium}w`);
  entries.push(`${full} ${KNOWN_WIDTHS.full}w`);
  return entries.length > 1 ? entries.join(", ") : undefined;
}

export function ProductImage({
  src,
  name,
  theme,
  ratio = "4 / 5",
  radius,
  alt,
  fit = "cover",
  background,
  sizes = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw",
  priority = false,
  src390 = null,
  src800 = null,
}: {
  src: string | null | undefined;
  name: string;
  theme: StoreTheme;
  /** The card's shape. A 4:5 card and a square thumbnail both use it. */
  ratio?: string;
  radius?: string;
  /**
   * How the picture fills its frame. `cover` crops, which is right when the frame and the photo share a
   * shape. A card in a 4:5 frame holding a square photo crops 10% off the top and the bottom — measured on
   * this shop's own six photos, one of them loses part of the product in that band. `contain` keeps the
   * whole photo and pads with the frame's own background, which is the same near-white as the photos.
   */
  fit?: "cover" | "contain";
  /** Set only where the picture is the content (the product page's main image). */
  alt?: string;
  /**
   * لون خلفية الإطار لما الصورة `contain`. الافتراضي خليط الأكسنت مع ورق المتجر؛ الصور اللي على خلفية
   * بيضا بتاخد ورق المتجر نفسه عشان الحواف ماتبانش كإطار ملوّن حوالين المنتج.
   */
  background?: string;
  sizes?: string;
  priority?: boolean;
  /**
   * نسخ أصغر من نفس الصورة (٣٩٠ · ٨٠٠) لو الرفع خزّنها. الـ`srcSet` بيتبني منها، والمتصفح بينزّل
   * اللي يكفي السلوت. النسخة الناقصة بتتشال من القايمة، فالصور القديمة بتفضل شغالة على الأصل.
   */
  src390?: string | null;
  src800?: string | null;
}) {
  const initial = (name.trim().match(/[\p{L}\p{N}]/u)?.[0] ?? "؟").toUpperCase();
  return (
    <div
      style={{
        aspectRatio: ratio,
        overflow: "hidden",
        borderRadius: radius,
        background: background ?? `color-mix(in srgb, ${theme.accent} 10%, ${theme.paper})`,
        display: "grid",
        placeItems: "center",
        position: "relative",
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="st-img-in"
          // القاعدة العامة في `header-client` بتفرض `cover` على صور الكروت بـ`!important`. الصورة اللي
          // طالبة `contain` (كارت واحد جانب منتج) بتعلّم نفسها، والقاعدة بتستثنيها.
          data-fit={fit}
          src={src}
          alt={alt ?? ""}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : "auto"}
          decoding="async"
          sizes={sizes}
          srcSet={imageSrcSet(src, src390, src800)}
          // المقاس الأصلي معلن قبل التحميل: النسبة محفوظة في الإطار، والقفزة بتبقى صفر.
          width={1000}
          height={1250}
          // `absolute` مقصود: الإطار بيحدد المربع، والصورة بتتمدد جواه بالظبط. من غير كده `height:100%`
          // بيتحسب على نسبة الصورة الأصلية، فالصورة تطلع أطول من الإطار وتتقص من فوق وتحت — والقص مرفوض.
          style={
            fit === "contain"
              ? { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", objectPosition: "center", display: "block" }
              : { width: "100%", height: "100%", objectFit: fit, objectPosition: "center", display: "block" }
          }
        />
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: 56,
            height: 56,
            borderRadius: 999,
            display: "grid",
            placeItems: "center",
            background: `color-mix(in srgb, ${theme.accent} 18%, transparent)`,
            color: theme.accent,
            fontSize: 26,
            fontWeight: 800,
          }}
        >
          {initial}
        </span>
      )}
    </div>
  );
}
