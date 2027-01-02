// أي نسخة من صورة الهيرو يقولها المتصفح، ومن فين.
//
// مقيس على الحي (٣٩٠px): صورة الهيرو ١٢٠٠×١٨٠٠ · ٨٥KB، وبتوصل بعد ١٠٢٨–١٣٥٢ms، والـLCP هو هي.
// الشاشة عندها ٣٩٠ بكسل، والصورة بتنزّل ١٢٠٠ — يعني ٤٫٦ ضعف البكسلات اللي الشاشة هتعرضها.
//
// قاعدتين:
// 1. **مفيش اختراع رابط**: لو المنتج مالوش نسخة ٨٠٠px مخزّنة، الدالة بترجّع `src` بس و`srcSet` فاضي —
//    الصفحة بتشتغل زي ما هي، ومفيش رابط بيضرب 404. النسخة الصغيرة بتتولد في الرفع جانب الأصل.
// 2. **الصورة بتتقدّم من عندنا**: الرابط بيمر على `/api/store/img` (كاش الحافة، نفس الأصل) لما يكون
//    في تخزين المتجر، ويفضل زي ما هو لأي أصل تاني.
import { proxiedImage } from "./image-proxy";

export type HeroSources = {
  /** الرابط اللي بيشتغل على أي حال. */
  src: string;
  /** نسختين بعرضين معروفين، أو `undefined` لما مفيش نسخة صغيرة. */
  srcSet?: string;
  sizes: string;
};

/** عرض النسختين: الأصل بيتحوّل في الرفع لأقصى ضلع ١٦٠٠، والنسخة الصغيرة ٨٠٠ بالظبط. */
export const HERO_WIDTHS = { small: 800, large: 1600 } as const;

export function heroSources(
  product: { image_url: string | null; image_800_url?: string | null } | null | undefined,
  sizes: string,
): HeroSources {
  const src = proxiedImage(product?.image_url?.trim() ?? "");
  const small = proxiedImage(product?.image_800_url?.trim() ?? "");
  if (!src) return { src: "", sizes };
  // نسخة بتشاور على نفس الملف مش نسخة: بتخلي المتصفح ينزّل نفس الحاجة مرتين.
  if (!small || small === src) return { src, sizes };
  return { src, srcSet: `${small} ${HERO_WIDTHS.small}w, ${src} ${HERO_WIDTHS.large}w`, sizes };
}
