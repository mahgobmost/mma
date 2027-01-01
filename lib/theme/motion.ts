// الحركة في المتجر: قيم بيقراها CSS، مفيش JS.
//
// التاجر كان بيقدر يغيّر ٣١٨ قيمة (ألوان/خطوط/تخطيط) ومايقدرش يخلي المتجر يتحرك: مفيش Ken Burns على
// صورة الهيرو، ولا ظهور عند السكرول، ولا رفعة للكارت. الحركة هنا بتتحوّل لمتغيّرات وسمات على جذر
// الصفحة، والقواعد في ستايل المتجر — يعني مفيش مكتبة، ومفيش سكربت بيتحمّل قبل أول صورة.
//
// **`prefers-reduced-motion` بيقفل كل حاجة**: الحركة اللي بتضايق واحد من كل تلاتة مش ميزة.
import type { Overrides } from "./tokens";

export type Motion = {
  /** تكبير بطيء لصورة الهيرو أول ما المتجر يفتح. */
  kenBurns: boolean;
  /** مدة التكبير بالثواني (12–20). */
  kenBurnsSeconds: number;
  /** ظهور الأقسام وهي داخلة الشاشة (CSS scroll-driven، من غير JS). */
  reveal: boolean;
  /** رفعة خفيفة للكارت عند الهوفر. */
  cardLift: boolean;
  /** إنترو: صور المتجر بتتحرك أول ما الصفحة تفتح، مرة واحدة في الجلسة. */
  intro: boolean;
  /** مدة الإنترو بالمللي (1500–2000). */
  introMs: number;
};

export const MOTION_DEFAULTS: Motion = { kenBurns: false, kenBurnsSeconds: 16, reveal: false, cardLift: false, intro: false, introMs: 1800 };

/** الحقول اللي اللوحة بتكتبها — نفس الأسماء اللي في مخطط الثيم. */
export const MOTION_KEYS = [
  "motion.kenBurns",
  "motion.kenBurnsSeconds",
  "motion.reveal",
  "motion.cardLift",
  "motion.intro",
  "motion.introMs",
] as const;

export function resolveMotion(overrides?: Overrides | null): Motion {
  const motion: Motion = { ...MOTION_DEFAULTS };
  if (!overrides) return motion;
  for (const [key, value] of Object.entries(overrides)) {
    if (key === "motion.kenBurns" || key === "motion.reveal" || key === "motion.cardLift" || key === "motion.intro") {
      const field = key.slice(7) as "kenBurns" | "reveal" | "cardLift" | "intro";
      motion[field] = String(value) === "true";
      continue;
    }
    if (key === "motion.introMs") {
      const value = Number(overrides[key]);
      // ٠.٨–٤ ثانية: أقل بتقطع الصورة قبل ما تتفهم، وأكتر بيحبس الزائر. كان السقف ٢ ثانية،
      // فحقل «المدة» في اللوحة كان بيقص أي رقم أكبر من غير ما يقول.
      if (Number.isFinite(value) && value >= 800 && value <= 4000) motion.introMs = Math.round(value);
      continue;
    }
    if (key === "motion.kenBurnsSeconds") {
      const seconds = Number(value);
      // المدى المقاس: أقل من ١٢ بيبقى اهتزاز، وأكتر من ٢٠ بيتحس كأنه واقف.
      if (Number.isFinite(seconds) && seconds >= 12 && seconds <= 20) motion.kenBurnsSeconds = Math.round(seconds);
    }
  }
  return motion;
}

/** المتغيّرات والسمات اللي ستايل المتجر بيقراها. */
export function motionVars(motion: Motion): Record<string, string> {
  return {
    "--st-motion-ken": motion.kenBurns ? "1" : "0",
    "--st-motion-ken-duration": `${motion.kenBurnsSeconds}s`,
    "--st-motion-reveal": motion.reveal ? "1" : "0",
    "--st-motion-lift": motion.cardLift ? "1" : "0",
    "--st-motion-intro": motion.intro ? "1" : "0",
    "--st-motion-intro-ms": `${motion.introMs}`, 
  };
}
