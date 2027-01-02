// وصف الصورة: الصورة اللي مالهاش وصف مالهاش صوت.
//
// قارئ الشاشة بيقول «صورة» وبس، ومحرك البحث بيشوف ملف اسمه `IMG_2931.jpg`. والوصف مش رفاهية: هو النص
// اللي بيوصف البانر للي مش شايفه، واللي بيظهر في نتائج الصور.
//
// المشكلة العملية إن «مفيش وصف» و«الصورة زخرفية» شكلهم واحد في الكود (`alt=""`)، والنتيجة إن كل صورة
// بتفضل «ناقصة وصف» للأبد. فالقرار هنا **ثلاث حالات، مش اتنين**:
//   * `written`   — التاجر كتب وصف، وده اللي بيتطبع.
//   * `decorative` — التاجر قال «دي زخرفة» (checkbox)، و`alt=""` بيتطبع **بقرار**.
//   * `missing`   — محدش قرر حاجة. دي اللي بتظهر في التقرير، ودي اللي بتتحسب.
//
// و`altFor` هي المصدر الوحيد اللي بيرندر بيقرا منه، فالتقرير والرندر مايختلفوش أبدًا.
import { readBanners } from "./banners";
import { readSections } from "./page-sections";

export type AltDecision = "written" | "decorative" | "missing";

export type AltRow = {
  /** مكان الصورة بلغة التاجر: «بانر ٢» · «قسم: نص وصورة». */
  where: string;
  /** نفس المكان بشكل يفهمه الكود — الشاشة بتبعت ده للكتابة، مش بتحلّله من النص. */
  target: { kind: "banner"; index: number } | { kind: "section"; id: string };
  /** لينك الصورة زي ما هو مخزّن. */
  url: string;
  /** الوصف المكتوب، أو `null`. */
  alt: string | null;
  decision: AltDecision;
};

export type AltResult = { alt: string; decision: AltDecision };

/**
 * اللي بيتطبع في `alt`، والقرار اللي وصلنا له.
 *
 * صورة مالهاش وصف ومش متعلّمة زخرفية = `alt=""` **بس وهي محسوبة ناقصة**. الرندر مايقدرش يعمل أكتر من
 * كده: مفيش نص يكتبه، وماينفعش يخترع نص.
 */
export function altFor(written: unknown, decorative: unknown): AltResult {
  const alt = typeof written === "string" ? written.trim() : "";
  if (alt) return { alt, decision: "written" };
  if (decorative === true) return { alt: "", decision: "decorative" };
  return { alt: "", decision: "missing" };
}

/** كل صورة في المتجر مالهاش قرار — دي اللي التقرير بيعرضها. */
export function missingAlt(body: unknown): AltRow[] {
  return imagesWithAlt(body).filter((row) => row.decision === "missing");
}

/** كل صورة في المتجر وقرارها، بالترتيب اللي التاجر شايفه. */
export function imagesWithAlt(body: unknown): AltRow[] {
  const options = (body as { options?: unknown } | null | undefined)?.options;
  const rows: AltRow[] = [];

  for (const [index, banner] of readBanners(options).entries()) {
    rows.push({
      where: `بانر ${index + 1}`,
      target: { kind: "banner", index },
      url: banner.image,
      alt: banner.alt,
      decision: altFor(banner.alt, banner.decorative).decision,
    });
  }

  for (const section of readSections((body as { sections?: unknown } | null | undefined)?.sections)) {
    if (!section.image) continue;
    rows.push({
      where: section.title ? `قسم: ${section.title}` : `قسم: ${section.kind}`,
      target: { kind: "section", id: section.id },
      url: section.image,
      alt: section.imageAlt ?? null,
      decision: altFor(section.imageAlt, section.imageDecorative).decision,
    });
  }

  return rows;
}

/** العدّ اللي التقرير بيعرضه في سطر واحد. */
export function altCounts(rows: AltRow[]): { written: number; decorative: number; missing: number } {
  return rows.reduce(
    (counts, row) => ({ ...counts, [row.decision]: counts[row.decision] + 1 }),
    { written: 0, decorative: 0, missing: 0 },
  );
}
