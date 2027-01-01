// نصوص المتجر اللي بيكتبها التاجر من لوحة التخصيص.
//
// المشكلة: اللوحة كانت بتعدّل ألوان وخطوط وتخطيط، ومفيش فيها حقل نص واحد. فكل متجر بيقول «اتفرج على اللي
// في المتجر، واختار اللي يعجبك» و«من ٨٥ ج.م» — نص افتراضي مش بتاعه، وهو أول حاجة أي حد بيشوفها.
//
// النصوص بتتخزن في نفس `themeOverrides` اللي اللوحة بتكتب فيه، بمفاتيح `copy.*`، وبتتقرا من مكان واحد.
// الفاضي = مفيش كلام من التاجر، والافتراضي بتاع المتجر بيشتغل زي ما هو.
import type { Overrides } from "../theme/tokens";

export type StoreCopy = {
  /** عنوان الهيرو. فاضي = اسم البراند. */
  heroTitle: string | null;
  /** السطر تحت العنوان. */
  heroLine: string | null;
  /** نص زرار الهيرو. */
  heroCta: string | null;
  /** نص شريط الإعلان. فاضي = جملة المتجر عن الاسترجاع والشحن. */
  announce: string | null;
};

export const COPY_DEFAULTS: StoreCopy = { heroTitle: null, heroLine: null, heroCta: null, announce: null };

export const COPY_KEYS = ["copy.heroTitle", "copy.heroLine", "copy.heroCta", "copy.announce"] as const;

const clean = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  // حد معقول: سطر واحد على شاشة. النص الأطول بيتقص عند التخزين في اللوحة، وهنا بنحمي العرض.
  return trimmed ? trimmed.slice(0, 160) : null;
};

export function storeCopy(overrides?: Overrides | null): StoreCopy {
  if (!overrides) return { ...COPY_DEFAULTS };
  return {
    heroTitle: clean(overrides["copy.heroTitle"]),
    heroLine: clean(overrides["copy.heroLine"]),
    heroCta: clean(overrides["copy.heroCta"]),
    announce: clean(overrides["copy.announce"]),
  };
}
