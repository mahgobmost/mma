// شكل فتحة المتجر: الثيم بيقترح واحد، والتاجر يقدر يغيّره من اللوحة.
//
// الطلب: هيرو **كولاج ٣ صور** جنب بعض والنص محقون في الصورة الوسطى — بدل صورة واحدة أو صورة + كلام
// جنبها. الشكل ده مش موجود في الثيمات الخمسة، فبيتضاف كاختيار مستقل (`hero.composition`) بدل ما يتغيّر
// شكل كل متجر بيستخدم الثيم ده.
export const HERO_COMPOSITIONS = ["theme", "collage", "stacked", "split", "band", "mosaic", "reverse"] as const;

export type HeroComposition = (typeof HERO_COMPOSITIONS)[number];

/** اللي الهيرو بيرسمه فعلًا: `theme` = اللي الثيم بيقوله، وأي اسم تاني = اختيار التاجر. */
export type HeroChoice = Exclude<HeroComposition, "theme">;

export const HERO_COMPOSITION_LABELS: Record<HeroComposition, string> = {
  theme: "زي الثيم",
  collage: "كولاج ٣ صور والنص في النص",
  stacked: "عنوان فوق وصورة تحت",
  split: "صورة جنب الكلام",
  band: "صورة بعرض الشاشة والكلام عليها",
  mosaic: "كلام وصورتين",
  reverse: "كارت كلام وصورة",
};

/** عدد صور الكولاج. تلاتة بالظبط: واحدة مش كولاج، وأكتر من تلاتة بيتحوّل لمعرض. */
export const COLLAGE_IMAGES = 3;

export function readHeroComposition(overrides?: Record<string, unknown> | null): HeroComposition {
  const value = overrides?.["hero.composition"];
  return typeof value === "string" && (HERO_COMPOSITIONS as readonly string[]).includes(value) ? (value as HeroComposition) : "theme";
}
