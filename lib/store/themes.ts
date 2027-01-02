// The five looks a store can wear, and the one place each of them is defined.
//
// Why tokens and not five sets of pages: the store's home and its product page are built once, and a
// theme is a different set of values handed to that same build. A theme that needed its own page code
// would drift the moment a section is added, and the merchant would be choosing between looks that
// are not the same product.
//
// The five are the ones a merchant here already knows by name from Shopify — Prestige, Impact, Dawn,
// Sense, Craft — rebuilt from their arrangement and proportions, not their files. Each is a starting
// point: every value below is a token, so the editor can move it afterwards.

// The six the shop started with, plus the fifteen from the library. A plain string is allowed too: an
// id from an older page is not an error, it is a page from before this list existed.
import { NEW_THEMES, NEW_THEME_IDS } from "./themes-new";
import { withApp20Overrides } from "./app20-presets";
// مكتبة الثيمات (`bm-*`) بتيجي بعقدها، والجسر في `themes-library-adapter` بيحوّلها لعقد المتجر.
import { LIBRARY_THEMES, LIBRARY_THEME_IDS } from "./themes-library-adapter";
import { readSectionSpace, type SectionSpace } from "./section-space";
import { readIntro, type Intro } from "./intro";
import { readHeroComposition } from "./hero-composition";

export type ThemeId = "prestige" | "dawn" | "sense" | "craft" | "tadafuq" | (string & {});

export type StoreTheme = {
  id: string;
  name: string;
  /** One line, in the merchant's words, saying what this look is for. */
  note: string;
  ink: string;
  muted: string;
  line: string;
  paper: string;
  card: string;
  /** A second paper, one step pinker, so sections can alternate without a hard edge. */
  soft: string;
  accent: string;
  /** Text that sits on the accent — white on a dark accent, ink on a light one. */
  accentInk: string;
  radius: number;
  gutter: number;
  maxWidth: number;
  font: string;
  /** The face for titles, prices and the wordmark — always paired with `font` above, never alone. */
  fontDisplay: string;
  h1: { size: number; line: number; weight: number; letter: string };
  h2: { size: number; line: number; weight: number };
  label: { size: number; weight: number; letter: string; transform: "uppercase" | "none" };
  body: { size: number; line: number };
  /** How the header sits: a hairline row, a solid band, or a centred wordmark with the nav under it. */
  header: "thin" | "band" | "centered";
  /**
   * How the top of the page opens: a stacked headline over the products, a split with the first product
   * beside the words, or a solid band that carries the headline. This is the difference a shopper sees
   * in the first screen, so two looks that differ only in colour read as one theme.
   */
  hero: "stacked" | "split" | "band" | "mosaic" | "reverse" | "collage";
  button: { radius: number; weight: number; transform: "uppercase" | "none" };
  /** The product tile: its picture ratio and the narrowest a column may get. */
  grid: { ratio: string; min: number };
  /** حجم عنوان الموبايل المكتوب في اللوحة. غايب = حجم العنوان على الديسكتوب بسقف ٦٤. */
  responsive?: { h1Mobile?: number };
  /** حشو الأقسام المكتوب في اللوحة (`section.<key>.paddingTop/Bottom`). غايب = الحشو القديم زي ما هو. */
  sectionSpace?: SectionSpace;
  /** إعدادات الإنترو (`intro.*`). غايب = الإنترو على شكله الافتراضي لو مفتوح. */
  intro?: Intro;
  /**
   * الأسعار بلون الأكسنت بدل الحبر (مرجع Vontx). غايب = الأسعار بالحبر زي كل الثيمات —
   * والحقل ده مش زينة: `--st-price` في `components/store/header-client.tsx` هو اللي بيقراه.
   */
  priceAccent?: boolean;
};

// The store pages are rendered by this app, so the font they name has to be one this app actually
// loads: IBM Plex Sans Arabic comes from the stylesheet in app/layout.tsx. Naming a font nobody
// fetches is how a page ends up asking for a face the browser does not have and painting the
// fallback, which reads as «the theme does not work».
// العائلة الأولى لازم تكون عائلة معرّفة في `app/fonts.css`. اللي كان هنا ("Bricolage Grotesque") مش
// معرّفة عندنا خالص: المتصفح بيطلبها، مابيلاقيهاش، ويقع على system-ui — يعني كل المتاجر كانت بتترسم
// بخط النظام وإحنا فاكرين إننا بنرسم بخط تاني.
const ARABIC = '"Almarai", "IBM Plex Sans Arabic", system-ui, -apple-system, sans-serif';
// Two faces, not one: the storefront sets its titles in Alexandria — a geometric Arabic display face
// with real weight at 700 and 800 — and its paragraphs in IBM Plex Sans Arabic, which is drawn for
// long reading at 16px. One face for both is what made the shop look like a form: the title and the
// body carried the same voice, so nothing led. Both files ship from /fonts; nothing is fetched at
// runtime, so the page never paints a fallback and reflows when a webfont arrives.
const ACCENT = "#c2185b";
// Warm neutrals, never pure white: a shop page under #fff reads as a form.
const PAPER = "#faf6f2";
const CARD = "#fefbf8";
const SOFT = "#fdf2f5";
const DISPLAY = '"Cairo", "Almarai", system-ui, sans-serif';

// كل ثيم بخطه: الخطوط دي كلها متحمّلة من `/fonts` (شوف `app/fonts.css`)، فاسم خط مش موجود عندنا
// بيقع على البديل وبيقرا كأن «الثيم مش شغّال». الأسماء هنا لازم تطابق العائلة في `fonts.css` بالحرف.
const SERIF = '"El Messiri", "IBM Plex Sans Arabic", serif';
const TAJAWAL = '"Tajawal", "IBM Plex Sans Arabic", system-ui, sans-serif';
const REadex = '"Readex Pro", "IBM Plex Sans Arabic", system-ui, sans-serif';
const BALOO = '"Baloo Bhaijaan 2", "IBM Plex Sans Arabic", system-ui, sans-serif';

export const THEMES: Record<string, StoreTheme> = {
  prestige: {
    id: "prestige",
    name: "Prestige",
    note: "هادئ وفخم: مساحات واسعة، خط كبير، لمسة واحدة غامقة.",
    ink: "#2b2326",
    muted: "#7b6d72",
    line: "#f2dde3",
    paper: PAPER,
    card: CARD,
    soft: SOFT,
    accent: "#2b2326",
    accentInk: "#faf6f2",
    radius: 2,
    gutter: 36,
    maxWidth: 1920,
    font: ARABIC,
    fontDisplay: SERIF,
    // Measured against the theme's own demo shop: a full-bleed picture hero with the words on it, four
    // cards across at 1440, tight leading, and small uppercase labels tracked wide.
    h1: { size: 128, line: 0.96, weight: 400, letter: "-0.04em" },
    h2: { size: 36, line: 1.15, weight: 700 },
    label: { size: 10, weight: 700, letter: "1.4px", transform: "uppercase" },
    body: { size: 14, line: 1.6 },
    header: "thin",
    hero: "band",
    button: { radius: 2, weight: 700, transform: "uppercase" },
    grid: { ratio: "4 / 5", min: 280 },
  },
  dawn: {
    id: "dawn",
    name: "Dawn",
    note: "دافي وبسيط: ورق كريمي، زوايا ناعمة، مناسب لكل منتج.",
    ink: "#2b2326",
    muted: "#7b6d72",
    line: "#f2dde3",
    paper: PAPER,
    card: CARD,
    soft: SOFT,
    accent: "#d97706",
    // الأكسنت الكهرماني فاتح: الأبيض عليه تباينه 3.19 — أقل من 4.5. حبر الثيم هو اللي بيتقري عليه.
    accentInk: "#1b1a16",
    radius: 2,
    gutter: 36,
    maxWidth: 1920,
    font: TAJAWAL,
    fontDisplay: TAJAWAL,
    h1: { size: 128, line: 0.96, weight: 400, letter: "-0.04em" },
    h2: { size: 36, line: 1.15, weight: 700 },
    label: { size: 10, weight: 700, letter: "1.4px", transform: "none" },
    body: { size: 14, line: 1.6 },
    header: "centered",
    hero: "split",
    button: { radius: 2, weight: 700, transform: "none" },
    grid: { ratio: "4 / 5", min: 230 },
  },
  sense: {
    id: "sense",
    name: "Sense",
    note: "هوا وخضرة: ألوان باردة، كروت مستديرة، إحساس طبي وطبيعي.",
    ink: "#2b2326",
    muted: "#7b6d72",
    line: "#f2dde3",
    paper: PAPER,
    card: CARD,
    soft: SOFT,
    accent: "#0f766e",
    accentInk: "#ffffff",
    radius: 2,
    gutter: 36,
    maxWidth: 1920,
    font: REadex,
    fontDisplay: REadex,
    h1: { size: 128, line: 0.96, weight: 400, letter: "-0.04em" },
    h2: { size: 36, line: 1.15, weight: 700 },
    label: { size: 10, weight: 700, letter: "1.4px", transform: "none" },
    body: { size: 14, line: 1.6 },
    header: "thin",
    hero: "mosaic",
    button: { radius: 2, weight: 700, transform: "none" },
    grid: { ratio: "1 / 1", min: 220 },
  },
  // The look the owner pointed at: the product photo carries the page, the type is quiet and large,
  // the cards are soft, and the one accent is the same green the app uses — so the shop and the board
  // that runs it read as one brand. Built from the arrangement of the themes he named, not their files.
  tadafuq: {
    id: "tadafuq",
    name: "تدفق",
    note: "صورة المنتج هي البطل: مساحات واسعة، كروت ناعمة، أخضر واحد غامق.",
    ink: "#2b2326",
    muted: "#7b6d72",
    line: "#f2dde3",
    paper: PAPER,
    card: CARD,
    soft: SOFT,
    accent: "#2563eb",
    accentInk: "#ffffff",
    radius: 2,
    gutter: 36,
    maxWidth: 1920,
    font: BALOO,
    fontDisplay: BALOO,
    h1: { size: 128, line: 0.96, weight: 400, letter: "-0.04em" },
    h2: { size: 36, line: 1.15, weight: 700 },
    label: { size: 10, weight: 700, letter: "1.4px", transform: "none" },
    body: { size: 14, line: 1.6 },
    header: "thin",
    hero: "split",
    button: { radius: 2, weight: 700, transform: "none" },
    grid: { ratio: "4 / 5", min: 260 },
  },
  craft: {
    id: "craft",
    name: "Craft",
    note: "يدوي وترابي: بني وورق، حواف قليلة الاستدارة، يحكي صنعة.",
    ink: "#2b2326",
    muted: "#7b6d72",
    line: "#f2dde3",
    paper: PAPER,
    card: CARD,
    soft: SOFT,
    accent: ACCENT,
    accentInk: "#ffffff",
    radius: 2,
    gutter: 36,
    maxWidth: 1920,
    font: ARABIC,
    fontDisplay: DISPLAY,
    h1: { size: 128, line: 0.96, weight: 400, letter: "-0.04em" },
    h2: { size: 36, line: 1.15, weight: 700 },
    label: { size: 10, weight: 700, letter: "1.4px", transform: "uppercase" },
    body: { size: 14, line: 1.6 },
    header: "thin",
    hero: "reverse",
    button: { radius: 2, weight: 700, transform: "none" },
    grid: { ratio: "4 / 5", min: 250 },
  },
};

/** The order the picker shows them in: Prestige first, because it is the one the owner asked for. */
// كاتب واحد للثيم: الضبط بيتطبق هنا مرة واحدة، فالمحرر والمتجر والاختبارات كلهم بيقروا نفس القيم.
const BASE_THEMES: Record<string, StoreTheme> = { ...THEMES, ...NEW_THEMES, ...LIBRARY_THEMES };

export const ALL_THEMES: Record<string, StoreTheme> = Object.fromEntries(
  Object.entries(BASE_THEMES).map(([id, theme]) => [id, withApp20Overrides(theme)]),
);

/** The look a page falls back to when it never chose one, or chose one this build does not carry. */
export const DEFAULT_THEME: StoreTheme = THEMES.prestige as StoreTheme;

export const THEME_ORDER: ThemeId[] = ["prestige", "tadafuq", "dawn", "sense", "craft", ...NEW_THEME_IDS, ...LIBRARY_THEME_IDS];

/** A page's theme, or Prestige when the page never chose one. An unknown id is not an error: it is a
 *  page from before the choice existed, and it should still open. */
export function themeById(id: string | null | undefined): StoreTheme {
  const key = (id ?? "") as ThemeId;
  const theme = ALL_THEMES[key] ?? DEFAULT_THEME;
  // العربي مابيتتباعدش: `letter-spacing` بيفصل الحروف الموصولة، فالكلمة بتتقرا حروف ورا بعض. الثيمات
  // الجديدة كانت بتحط 2.4px على الليبل، والليبل ده بيوصل inline على الـJSX في ست صفحات — يعني قاعدة CSS
  // مش هتغلبه. التصفير هنا بيغطيهم كلهم من مكان واحد، وأي تعديل صريح من التاجر في اللوحة لسه بيغلب.
  return theme.label.letter === "0" || theme.label.letter === "0px" ? theme : { ...theme, label: { ...theme.label, letter: "0" } };
}

/**
 * What a merchant changed on top of a theme. Flat keys, because this is what a form edits and what a
 * file carries: `{ accent: ACCENT, radius: 8 }`. Only keys a theme actually has are applied, so a
 * pasted file cannot introduce a token the pages do not read.
 */
export type ThemeOverrides = Record<string, string | number>;

const COLOUR_KEYS = ["ink", "muted", "line", "paper", "card", "accent", "accentInk"] as const;

/**
 * The names the theme editor gives its colour fields, and the theme colour each one paints.
 *
 * The editor's schema is element-shaped (`color.announce.bg`), the storefront paints from the theme's core
 * colours, and the two never met: a colour was saved under an element name that this module ignored.
 */
const ELEMENT_TO_FIELD: Record<string, keyof StoreTheme> = {
  "color.page.bg": "paper",
  "color.page.fg": "ink",
  "color.page.muted": "muted",
  "color.page.border": "line",
  "color.card.bg": "card",
  "color.card.media": "soft",
  "color.announce.bg": "accent",
  "color.announce.fg": "accentInk",
  "color.button.primary.bg": "accent",
  "color.button.primary.fg": "accentInk",
  "color.hero.cta.bg": "accent",
  "color.hero.cta.fg": "accentInk",
};

/** A theme with the merchant's own values laid over it. A key the theme does not have is ignored. */
export function applyOverrides(base: StoreTheme, overrides: ThemeOverrides | null | undefined): StoreTheme {
  if (!overrides || typeof overrides !== "object") return base;
  const next: StoreTheme = { ...base, h1: { ...base.h1 }, h2: { ...base.h2 }, label: { ...base.label }, body: { ...base.body }, button: { ...base.button }, grid: { ...base.grid } };
  for (const key of COLOUR_KEYS) {
    const value = overrides[key];
    if (typeof value === "string" && /^#[0-9a-fA-F]{3,8}$/.test(value)) next[key] = value;
  }
  const num = (key: string): number | null => {
    const value = Number(overrides[key]);
    return Number.isFinite(value) ? value : null;
  };
  const radius = num("radius");
  if (radius !== null && radius >= 0 && radius <= 60) next.radius = Math.round(radius);
  const gutter = num("gutter");
  if (gutter !== null && gutter >= 0 && gutter <= 80) next.gutter = Math.round(gutter);
  const maxWidth = num("maxWidth");
  if (maxWidth !== null && maxWidth >= 720 && maxWidth <= 1920) next.maxWidth = Math.round(maxWidth);
  const h1Size = num("h1Size");
  if (h1Size !== null && h1Size >= 18 && h1Size <= 96) next.h1 = { ...next.h1, size: Math.round(h1Size) };
  const h1Weight = num("h1Weight");
  if (h1Weight !== null && h1Weight >= 300 && h1Weight <= 900) next.h1 = { ...next.h1, weight: Math.round(h1Weight / 100) * 100 };
  const bodySize = num("bodySize");
  if (bodySize !== null && bodySize >= 12 && bodySize <= 24) next.body = { ...next.body, size: Math.round(bodySize) };
  const bodyLine = num("bodyLine");
  if (bodyLine !== null && bodyLine >= 1.2 && bodyLine <= 2.6) next.body = { ...next.body, line: Math.round(bodyLine * 100) / 100 };
  const btnRadius = num("btnRadius");
  if (btnRadius !== null && btnRadius >= 0 && btnRadius <= 999) next.button = { ...next.button, radius: Math.round(btnRadius) };
  const btnWeight = num("btnWeight");
  if (btnWeight !== null && btnWeight >= 400 && btnWeight <= 900) next.button = { ...next.button, weight: Math.round(btnWeight / 100) * 100 };
  if (typeof overrides.gridRatio === "string" && /^\d+\s*\/\s*\d+$/.test(overrides.gridRatio)) next.grid = { ...next.grid, ratio: overrides.gridRatio };
  const gridMin = num("gridMin");
  if (gridMin !== null && gridMin >= 160 && gridMin <= 420) next.grid = { ...next.grid, min: Math.round(gridMin) };
  if (typeof overrides.font === "string" && overrides.font.trim().length >= 3 && overrides.font.length <= 200) next.font = overrides.font.trim();
  // Titles are a second face, not the same one: `fontDisplay` is what the headings, the prices and the
  // wordmark paint with, and a screen that saved only `font` left every heading in the preset's face.
  if (typeof overrides.fontDisplay === "string" && overrides.fontDisplay.trim().length >= 3 && overrides.fontDisplay.length <= 200) next.fontDisplay = overrides.fontDisplay.trim();
  // The theme editor speaks in element names (`color.button.primary.bg`), and this function only knew the
  // theme's own colour keys. So a colour saved from the editor was stored under a key nobody here read:
  // the shop kept the preset, and the storefront's own `:root` block — painted from these fields — put the
  // old accent back over the variables the page had resolved. One bridge, so a saved colour reaches a page.
  for (const [key, field] of Object.entries(ELEMENT_TO_FIELD)) {
    const raw = overrides[key];
    if (typeof raw === "string" && /^#[0-9a-fA-F]{3,8}$/.test(raw)) (next as unknown as Record<string, string>)[field] = raw;
  }
  // المفاتيح المسمّاة بالطبقة (`type.h1.sizeDesktop`, `type.h1.weight`, `type.h1.family`,
  // `layout.buttonRadius`). المحرّر الجديد بيحفظ بالشكل ده، والدالة دي كانت بتقرا المفاتيح القديمة بس
  // (`h1Size`, `fontDisplay`) — فالتخصيص كان بيتحفظ ويوصل للـ`resolved.type`، والـtheme object اللي
  // السيرفر بيستلمه (والـ`:root` اللي الهيدر بيرسمه) بيرجع للبرِسِت: 78px · 400 · Playfair.
  const typeNum = (key: string, min: number, max: number): number | null => {
    const value = Number(overrides[key]);
    if (!Number.isFinite(value) || value < min || value > max) return null;
    return value;
  };
  const typeText = (key: string): string | null => {
    const value = overrides[key];
    return typeof value === "string" && value.trim().length >= 1 && value.length <= 200 ? value.trim() : null;
  };
  const displayFamily = typeText("type.h1.family");
  if (displayFamily) next.fontDisplay = displayFamily;
  const bodyFamily = typeText("type.body.family");
  if (bodyFamily) next.font = bodyFamily;
  const h1Desktop = typeNum("type.h1.sizeDesktop", 18, 160);
  const h1Mobile = typeNum("type.h1.sizeMobile", 8, 96);
  const h1TypeWeight = typeNum("type.h1.weight", 100, 900);
  const h1Line = typeNum("type.h1.lineHeight", 0.8, 3);
  const h1Letter = typeText("type.h1.letterSpacing");
  if (h1Desktop !== null) next.h1 = { ...next.h1, size: Math.round(h1Desktop) };
  if (h1TypeWeight !== null) next.h1 = { ...next.h1, weight: Math.round(h1TypeWeight / 100) * 100 };
  if (h1Line !== null) next.h1 = { ...next.h1, line: Math.round(h1Line * 100) / 100 };
  if (h1Letter !== null) next.h1 = { ...next.h1, letter: h1Letter };
  // `responsive.h1Mobile` مش في نوع StoreTheme، والـCSS بياخده من `h1.size` لو مش موجود — بنكتبه في
  // الكائن وقت التنفيذ عشان `:root` يوصله زي ما هو.
  if (h1Mobile !== null) (next as unknown as Record<string, unknown>).responsive = { ...((next as unknown as { responsive?: { h1Mobile: number } }).responsive ?? {}), h1Mobile: Math.round(h1Mobile) };
  const h2Desktop = typeNum("type.h2.sizeDesktop", 12, 120);
  const h2Weight = typeNum("type.h2.weight", 100, 900);
  const h2Line = typeNum("type.h2.lineHeight", 0.8, 3);
  if (h2Desktop !== null) next.h2 = { ...next.h2, size: Math.round(h2Desktop) };
  if (h2Weight !== null) next.h2 = { ...next.h2, weight: Math.round(h2Weight / 100) * 100 };
  if (h2Line !== null) next.h2 = { ...next.h2, line: Math.round(h2Line * 100) / 100 };
  // h3 مش في نوع StoreTheme، فبينزل في الكائن وقت التنفيذ و`resolveType` بيقراه.
  const h3Desktop = typeNum("type.h3.sizeDesktop", 10, 96);
  if (h3Desktop !== null) {
    const withH3 = next as unknown as Record<string, unknown>;
    const existing = (withH3.h3 ?? {}) as Record<string, unknown>;
    withH3.h3 = { line: 1.2, weight: 700, ...existing, size: Math.round(h3Desktop) };
  }
  const bodyDesktop = typeNum("type.body.sizeDesktop", 12, 24);
  const bodyLineHeight = typeNum("type.body.lineHeight", 1.2, 2.6);
  if (bodyDesktop !== null) next.body = { ...next.body, size: Math.round(bodyDesktop) };
  if (bodyLineHeight !== null) next.body = { ...next.body, line: Math.round(bodyLineHeight * 100) / 100 };
  const layoutButtonRadius = typeNum("layout.buttonRadius", 0, 999);
  if (layoutButtonRadius !== null) next.button = { ...next.button, radius: Math.round(layoutButtonRadius) };
  // حشو الأقسام المكتوب في اللوحة بيتحوّل هنا مرة واحدة، والصفحات بترسمه من متغيّرات `--st-sec-*`.
  // من غير السطر ده الحقل بيتحفظ ويوصل للـ`resolved` ومحدش بيرسمه — وده كان عيب مقيس: 112 محفوظة
  // والقسم بيرسم 64.
  const sectionSpace = readSectionSpace(overrides as unknown as Record<string, unknown>);
  if (Object.keys(sectionSpace).length) (next as StoreTheme).sectionSpace = sectionSpace;
  // إعدادات الإنترو: ستايل/عدد صور/مصدرها/اللوجو/لون الخلفية. مكتوبة هنا عشان كل صفحة بتاخد الثيم
  // توصله من غير prop جديد لكل واحدة.
  (next as StoreTheme).intro = readIntro(overrides);
  // شكل الفتحة: «كولاج ٣ صور» اختيار مستقل، والافتراضي شكل الثيم زي ما هو.
  const composition = readHeroComposition(overrides as unknown as Record<string, unknown>);
  if (composition !== "theme") (next as StoreTheme).hero = composition;
  return next;
}

/**
 * A colour at a fraction of its strength, for the scrims a picture needs under text.
 *
 * The storefront painted its tile scrims with a literal `rgba(194,24,91,…)` — the preset crimson — so a
 * merchant could change her accent to any colour and those gradients stayed pink. A colour that belongs to
 * the brand comes from the theme; a colour that belongs to the design is black. Neither is a literal.
 */
export function withAlpha(hex: string, alpha: number): string {
  const value = String(hex ?? "").trim();
  const short = /^#([0-9a-fA-F]{3})$/.exec(value);
  const long = /^#([0-9a-fA-F]{6})$/.exec(value);
  const six = long?.[1] ?? (short?.[1] ? short[1].split("").map((d) => d + d).join("") : null);
  const digits = six ?? null;
  if (!digits) return `rgba(0,0,0,${Math.max(0, Math.min(1, alpha))})`;
  const r = parseInt(digits.slice(0, 2), 16);
  const g = parseInt(digits.slice(2, 4), 16);
  const b = parseInt(digits.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, alpha))})`;
}

/** The keys the customiser edits, in the order it shows them, with what each one is in Arabic. */
export const OVERRIDE_FIELDS: Array<{ key: string; label: string; kind: "colour" | "number" | "text"; hint?: string }> = [
  { key: "accent", label: "لون البراند", kind: "colour" },
  { key: "paper", label: "خلفية الصفحة", kind: "colour" },
  { key: "card", label: "خلفية الكروت", kind: "colour" },
  { key: "ink", label: "لون النص", kind: "colour" },
  { key: "line", label: "لون الخطوط", kind: "colour" },
  { key: "radius", label: "استدارة الكروت (px)", kind: "number" },
  { key: "h1Size", label: "حجم العنوان الكبير (px)", kind: "number" },
  { key: "bodySize", label: "حجم النص (px)", kind: "number" },
  { key: "btnRadius", label: "استدارة الزرار (px)", kind: "number", hint: "٩٩٩ = زرار دائري" },
  { key: "gridMin", label: "أقل عرض لكارت منتج (px)", kind: "number" },
  { key: "font", label: "الخط", kind: "text", hint: "اسم خط أو قايمة خطوط CSS" },
];

/** What a theme currently says for one of the customiser's keys, so a field starts filled. */
export function overrideValue(theme: StoreTheme, key: string): string | number {
  switch (key) {
    case "h1Size": return theme.h1.size;
    case "h1Weight": return theme.h1.weight;
    case "bodySize": return theme.body.size;
    case "bodyLine": return theme.body.line;
    case "btnRadius": return theme.button.radius;
    case "btnWeight": return theme.button.weight;
    case "gridRatio": return theme.grid.ratio;
    case "gridMin": return theme.grid.min;
    case "font": return theme.font;
    default: {
      const flat = (theme as unknown as Record<string, unknown>)[key];
      return typeof flat === "string" || typeof flat === "number" ? flat : "";
    }
  }
}

/** The list the picker draws: enough to preview a card without shipping the whole token set. */
export function themeSummaries(): Array<Pick<StoreTheme, "id" | "name" | "note" | "accent" | "paper" | "ink" | "muted" | "line" | "radius" | "card">> {
  return THEME_ORDER.map((id) => {
    const theme = ALL_THEMES[id] ?? DEFAULT_THEME;
    return { id: theme.id, name: theme.name, note: theme.note, accent: theme.accent, paper: theme.paper, ink: theme.ink, muted: theme.muted, line: theme.line, radius: theme.radius, card: theme.card };
  });
}

/** A section's vertical rhythm: generous on a desktop, tighter on a phone. */
export function sectionPad(compact = false): string {
  // The reference shop breathes: 96px above and below a section on a wide screen, 56px on a phone.
  // Sections used to sit 26–56px apart, which is why the page read as one long strip.
  return compact ? "clamp(32px, 5vw, 64px) 0" : "clamp(56px, 8vw, 96px) 0";
}

/** The space between a section's title and what sits under it. */
export const TITLE_GAP = "clamp(28px, 4vw, 48px)";
