// مكتبة الثيمات (`themes-library.ts`) بتتكلم بعقدها هي، والمتجر بيتكلم بعقد `StoreTheme`.
//
// الملف ده الجسر الوحيد بينهم: كل حقل في `BmTheme` إما بيتحوّل لحقل المتجر، أو مكتوب في
// `LIBRARY_DROPPED` بسبب. الحقل اللي بيتكتب ومفيش ليه قارئ أسوأ من الحقل الغايب: التاجر بيختار
// ثيم فاكر إنه جاب شكله، والفرق بيبان في المتجر من غير ما يعرف السبب — فالحارس بيفشل لو ظهر حقل
// جديد في المكتبة مش متحوّل ومش معلن.
import type { StoreTheme } from "./themes";
import { SECTION_SPACE_KEYS } from "./section-space";
// المكتبة الكاملة (١٩ نسخة المكتبة + ٤٤ جديدة = ٦٣). قايمة الـ١٩ في `themes-library.ts` هي أصل
// الحكاية مش قارئها: أي حد بيقرا منها بيرمي ٤٤ ثيم من غير ما يقول.
import { BM_LIBRARY_ALL as BM_LIBRARY, type BmTheme } from "./themes-library";

/** حقول في المكتبة مالها قارئ في المتجر لسه. مسجّلة، مش مسكوت عنها. */
export const LIBRARY_DROPPED = {
  mode: "المتجر مابيبدّلش فاتح/غامق من الثيم — الخلفية والألوان هي اللي بتقول.",
  shadow: "الظل عند المتجر قيمة واحدة (`FRAMES`) مش لكل ثيم؛ الثيمات اللي عايزة ظل مختلف محتاجة قارئ.",
  footer: "الفوتر في المتجر شكل واحد؛ أنماط `columns/minimal/statement` محتاجة رسم تاني.",
  h3: "المتجر بياخد سلم العناوين من `TYPE_SCALE` مرة واحدة لكل المتاجر.",
  h4: "المتجر بياخد سلم العناوين من `TYPE_SCALE` مرة واحدة لكل المتاجر.",
  h5: "المتجر بياخد سلم العناوين من `TYPE_SCALE` مرة واحدة لكل المتاجر.",
  h6: "المتجر بياخد سلم العناوين من `TYPE_SCALE` مرة واحدة لكل المتاجر.",
} as const satisfies Record<string, string>;

const HEROES = ["stacked", "split", "band", "mosaic", "reverse", "collage"] as const;
type StoreHero = (typeof HEROES)[number];

const heroOf = (hero: BmTheme["hero"]): StoreHero =>
  (HEROES as readonly string[]).includes(hero) ? (hero as StoreHero) : "stacked";

const transformOf = (value: string): "uppercase" | "none" => (value === "uppercase" ? "uppercase" : "none");

/** حشو الأقسام: رقم واحد في المكتبة (`space.section`) لكل الأقسام — وده اللي القارئ بيفهمه. */
const spaceOf = (section: number) =>
  Object.fromEntries(SECTION_SPACE_KEYS.map((key) => [key, { top: section, bottom: section }]));

export function toStoreTheme(bm: BmTheme): StoreTheme {
  return {
    id: bm.id,
    name: bm.name,
    note: bm.note,
    ink: bm.ink,
    muted: bm.muted,
    line: bm.line,
    paper: bm.paper,
    card: bm.card,
    soft: bm.soft,
    accent: bm.accent,
    accentInk: bm.accentInk,
    radius: bm.radius,
    gutter: bm.gutter,
    maxWidth: bm.maxWidth,
    font: bm.font,
    fontDisplay: bm.fontDisplay,
    h1: { size: bm.h1.size, line: bm.h1.line, weight: bm.h1.weight, letter: bm.h1.letter },
    h2: { size: bm.h2.size, line: bm.h2.line, weight: bm.h2.weight },
    label: { size: bm.label.size, weight: bm.label.weight, letter: bm.label.letter, transform: transformOf(bm.label.transform) },
    body: { size: bm.body.size, line: bm.body.line },
    header: bm.header,
    hero: heroOf(bm.hero),
    button: { radius: bm.button.radius, weight: bm.button.weight, transform: transformOf(bm.button.transform) },
    grid: { ratio: bm.grid.ratio, min: bm.grid.min },
    responsive: { h1Mobile: bm.responsive.h1Mobile },
    sectionSpace: spaceOf(bm.space.section),
    // الأسعار بالأكسنت في الثيمات اللي بتطلبها (مرجع Vontx). الغياب = الأسعار بالحبر زي كل الثيمات.
    ...(bm.priceAccent ? { priceAccent: true } : {}),
  };
}

export const LIBRARY_THEMES: Record<string, StoreTheme> = Object.fromEntries(
  BM_LIBRARY.map((theme) => [theme.id, toStoreTheme(theme)]),
);

export const LIBRARY_THEME_IDS: string[] = BM_LIBRARY.map((theme) => theme.id);
