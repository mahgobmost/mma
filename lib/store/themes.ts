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

export type ThemeId = "prestige" | "impact" | "dawn" | "sense" | "craft";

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
  accent: string;
  /** Text that sits on the accent — white on a dark accent, ink on a light one. */
  accentInk: string;
  radius: number;
  gutter: number;
  maxWidth: number;
  font: string;
  h1: { size: number; line: number; weight: number; letter: string };
  h2: { size: number; line: number; weight: number };
  label: { size: number; weight: number; letter: string; transform: "uppercase" | "none" };
  body: { size: number; line: number };
  /** How the header sits: a hairline row, a solid band, or a centred wordmark with the nav under it. */
  header: "thin" | "band" | "centered";
  button: { radius: number; weight: number; transform: "uppercase" | "none" };
  /** The product tile: its picture ratio and the narrowest a column may get. */
  grid: { ratio: string; min: number };
};

const ARABIC = '"Noto Kufi Arabic", "Segoe UI", Tahoma, system-ui, sans-serif';

export const THEMES: Record<ThemeId, StoreTheme> = {
  prestige: {
    id: "prestige",
    name: "Prestige",
    note: "هادئ وفخم: مساحات واسعة، خط كبير، لمسة واحدة غامقة.",
    ink: "#111111",
    muted: "#6b6b6b",
    line: "#e5e2dd",
    paper: "#fbfaf8",
    card: "#ffffff",
    accent: "#1f3b2c",
    accentInk: "#ffffff",
    radius: 2,
    gutter: 20,
    maxWidth: 1180,
    font: ARABIC,
    h1: { size: 40, line: 1.25, weight: 700, letter: "-0.5px" },
    h2: { size: 26, line: 1.35, weight: 700 },
    label: { size: 11, weight: 700, letter: "2px", transform: "uppercase" },
    body: { size: 15, line: 1.9 },
    header: "thin",
    button: { radius: 2, weight: 700, transform: "none" },
    grid: { ratio: "4 / 5", min: 240 },
  },
  impact: {
    id: "impact",
    name: "Impact",
    note: "جسور وصريح: أسود وأبيض، عنوان ضخم، زرار أحمر.",
    ink: "#0a0a0a",
    muted: "#555555",
    line: "#111111",
    paper: "#ffffff",
    card: "#ffffff",
    accent: "#d40000",
    accentInk: "#ffffff",
    radius: 0,
    gutter: 16,
    maxWidth: 1320,
    font: ARABIC,
    h1: { size: 50, line: 1.08, weight: 800, letter: "-1.5px" },
    h2: { size: 28, line: 1.2, weight: 800 },
    label: { size: 11, weight: 800, letter: "1.5px", transform: "uppercase" },
    body: { size: 16, line: 1.7 },
    header: "band",
    button: { radius: 0, weight: 800, transform: "uppercase" },
    grid: { ratio: "1 / 1", min: 260 },
  },
  dawn: {
    id: "dawn",
    name: "Dawn",
    note: "دافي وبسيط: ورق كريمي، زوايا ناعمة، مناسب لكل منتج.",
    ink: "#1a1a1a",
    muted: "#6b6257",
    line: "#ece5da",
    paper: "#fffdf8",
    card: "#ffffff",
    accent: "#b4530a",
    accentInk: "#ffffff",
    radius: 14,
    gutter: 22,
    maxWidth: 1200,
    font: ARABIC,
    h1: { size: 38, line: 1.3, weight: 600, letter: "-0.3px" },
    h2: { size: 24, line: 1.4, weight: 600 },
    label: { size: 12, weight: 700, letter: "1px", transform: "none" },
    body: { size: 15, line: 1.85 },
    header: "centered",
    button: { radius: 10, weight: 700, transform: "none" },
    grid: { ratio: "4 / 5", min: 230 },
  },
  sense: {
    id: "sense",
    name: "Sense",
    note: "هوا وخضرة: ألوان باردة، كروت مستديرة، إحساس طبي وطبيعي.",
    ink: "#10201c",
    muted: "#5c6f69",
    line: "#d9e8e3",
    paper: "#f5fbf9",
    card: "#ffffff",
    accent: "#0f766e",
    accentInk: "#ffffff",
    radius: 20,
    gutter: 22,
    maxWidth: 1120,
    font: ARABIC,
    h1: { size: 36, line: 1.35, weight: 600, letter: "0" },
    h2: { size: 23, line: 1.45, weight: 600 },
    label: { size: 12, weight: 600, letter: "0.5px", transform: "none" },
    body: { size: 15, line: 1.9 },
    header: "thin",
    button: { radius: 999, weight: 700, transform: "none" },
    grid: { ratio: "1 / 1", min: 220 },
  },
  craft: {
    id: "craft",
    name: "Craft",
    note: "يدوي وترابي: بني وورق، حواف قليلة الاستدارة، يحكي صنعة.",
    ink: "#241d16",
    muted: "#6f6357",
    line: "#e3d9c9",
    paper: "#f7f3ec",
    card: "#fffdf9",
    accent: "#8a5a2b",
    accentInk: "#ffffff",
    radius: 6,
    gutter: 24,
    maxWidth: 1160,
    font: ARABIC,
    h1: { size: 42, line: 1.22, weight: 600, letter: "-0.4px" },
    h2: { size: 25, line: 1.35, weight: 600 },
    label: { size: 11, weight: 700, letter: "2.5px", transform: "uppercase" },
    body: { size: 15, line: 1.9 },
    header: "thin",
    button: { radius: 4, weight: 700, transform: "none" },
    grid: { ratio: "4 / 5", min: 250 },
  },
};

/** The order the picker shows them in: Prestige first, because it is the one the owner asked for. */
export const THEME_ORDER: ThemeId[] = ["prestige", "impact", "dawn", "sense", "craft"];

/** A page's theme, or Prestige when the page never chose one. An unknown id is not an error: it is a
 *  page from before the choice existed, and it should still open. */
export function themeById(id: string | null | undefined): StoreTheme {
  const key = (id ?? "") as ThemeId;
  return THEMES[key] ?? THEMES.prestige;
}

/** The list the picker draws: enough to preview a card without shipping the whole token set. */
export function themeSummaries(): Array<Pick<StoreTheme, "id" | "name" | "note" | "accent" | "paper" | "ink" | "muted" | "line" | "radius" | "card">> {
  return THEME_ORDER.map((id) => {
    const theme = THEMES[id];
    return { id: theme.id, name: theme.name, note: theme.note, accent: theme.accent, paper: theme.paper, ink: theme.ink, muted: theme.muted, line: theme.line, radius: theme.radius, card: theme.card };
  });
}

/** A section's vertical rhythm: generous on a desktop, tighter on a phone. */
export function sectionPad(compact = false): string {
  return compact ? "28px 0" : "clamp(32px, 6vw, 72px) 0";
}
