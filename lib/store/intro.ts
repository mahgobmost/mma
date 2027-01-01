// الإنترو: إعداداته من لوحة التخصيص، وشكله بيتغيّر بالستايل اللي التاجر بيختاره.
//
// الطلب: «والصور المتحركة أول لما أفتح السايت» + **٣ ستايلات** وتحكم كامل. الستايلات:
//   layers  — الصورة الكبيرة + مصغّرتين + اللوجو (اللي كان موجود)
//   curtain — كيرتن بيتفتح من النص ويكشف المتجر
//   mosaic  — ٤–٦ صور بتدخل بتتابع ٦٠ms
// والتحكم: المدة · عدد الصور · المصدر (صور المتجر تلقائي / يدوي) · اللوجو · لون الخلفية. التخطّي بأي
// دوس/سكرول و«مرة في الجلسة» و`prefers-reduced-motion` مسؤولية المكوّن (`intro.tsx`) و`intro-timing.ts`.
import type { Overrides } from "../theme/tokens";

export type IntroStyle = "layers" | "curtain" | "mosaic" | "turntable";
export const INTRO_STYLES: Array<{ value: IntroStyle; label: string }> = [
  { value: "layers", label: "طبقة صور — صورة كبيرة ومصغّرتين" },
  { value: "curtain", label: "كيرتن — ستارة بتتفتح من النص" },
  { value: "mosaic", label: "موزاييك — ٤–٦ صور بتتابع" },
  { value: "turntable", label: "دوّار — الصورة بتلف زي فيديو منتج" },
];

export type IntroSource = "auto" | "manual";

export type Intro = {
  style: IntroStyle;
  /** عدد الصور اللي بتتعرض (٢–٦). */
  count: number;
  /** تلقائي = صور المتجر نفسها، يدوي = الصور اللي كتبها التاجر. */
  source: IntroSource;
  /** صور يدوية، بترتيبها. */
  images: string[];
  /** اللوجو/اسم المتجر في النص. */
  logo: boolean;
  /** لون خلفية الإنترو. `null` = ورقة الثيم. */
  bg: string | null;
  /** سرعة لفة الدوّار بالثواني للفة كاملة (٨–٢٠). */
  spinSeconds: number;
  /** اتجاه اللفة: يمين (مع عقارب الساعة من فوق) أو شمال. */
  spinDirection: "right" | "left";
};

// المدة مش هنا: `motion.introMs` هي الحقل الوحيد للمدة (وسّعنا مداها لـ٨٠٠–٤٠٠٠ بدل ١٥٠٠–٢٠٠٠)،
// فمفيش حقلين لنفس الرقم.
export const INTRO_DEFAULTS: Intro = { style: "layers", count: 4, source: "auto", images: [], logo: true, bg: null, spinSeconds: 14, spinDirection: "right" };

/** الدوّار بياخد ١–٣ صور بس: أكتر من كده مش بيبان في لفة واحدة، وبيبقى سلايدر مش فيديو منتج. */
export const TURNTABLE_MAX_IMAGES = 3;

/** الحقول اللي اللوحة بتكتبها. كل مفتاح هنا لازم يتقرا في `readIntro` — الحارس في التيست. */
export const INTRO_KEYS = [
  "intro.style",
  "intro.count",
  "intro.source",
  "intro.images",
  "intro.logo",
  "intro.bg",
  "intro.spinSeconds",
  "intro.direction",
] as const;

const isStyle = (value: unknown): value is IntroStyle => INTRO_STYLES.some((entry) => entry.value === value);

/** صور التاجر: سطر لكل صورة أو فواصل. بس http(s) أو مسار داخلي — مفيش سكربت ولا `data:`. */
export function readIntroImages(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  return raw
    .split(/[\n,]+/)
    .map((line) => line.trim())
    .filter((line) => /^(https?:\/\/|\/)/.test(line) && line.length <= 500)
    .slice(0, 6);
}

export function readIntro(overrides?: Overrides | null): Intro {
  const intro: Intro = { ...INTRO_DEFAULTS, images: [] };
  if (!overrides) return intro;
  const style = overrides["intro.style"];
  if (isStyle(style)) intro.style = style;
  const count = Number(overrides["intro.count"]);
  if (Number.isFinite(count) && count >= 2 && count <= 6) intro.count = Math.round(count);
  const source = overrides["intro.source"];
  if (source === "manual" || source === "auto") intro.source = source;
  intro.images = readIntroImages(overrides["intro.images"]);
  if (typeof overrides["intro.logo"] === "string") intro.logo = overrides["intro.logo"] !== "false";
  const bg = overrides["intro.bg"];
  if (typeof bg === "string" && /^#[0-9a-fA-F]{3,8}$/.test(bg)) intro.bg = bg;
  const spin = Number(overrides["intro.spinSeconds"]);
  // ٨–٢٠ ثانية للفة: أقل بيبقى دوخة، وأكتر بيبقى الصورة واقفة.
  if (Number.isFinite(spin) && spin >= 8 && spin <= 20) intro.spinSeconds = Math.round(spin);
  const direction = overrides["intro.direction"];
  if (direction === "left" || direction === "right") intro.spinDirection = direction;
  return intro;
}

/**
 * الصور اللي هتتعرض فعلًا: صور التاجر لو اختار «يدوي» وعنده صور، وإلا صور المتجر بترتيبها.
 * عدد الصور من الحقل، والفاضي بيتقفل عنده (مفيش صورة مخترعة، ومفيش صورة مكرّرة).
 */
export function introImagesFor(intro: Intro, shopImages: string[]): string[] {
  const manual = intro.source === "manual" ? intro.images : [];
  const pool = manual.length ? manual : shopImages;
  const cap = intro.style === "turntable" ? Math.min(intro.count, TURNTABLE_MAX_IMAGES) : intro.count;
  return Array.from(new Set(pool.filter(Boolean))).slice(0, cap);
}
