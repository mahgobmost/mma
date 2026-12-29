// Moving a look from one page to another: the font, the colours, and the sizes that go with them.
//
// A merchant builds a page she likes and wants the next one to look the same. Copying the whole
// settings object would carry the sections, the words and the product facts with it, which is how a
// second product ends up with the first one's headline. This picks only the theme keys out, so what
// travels is the look and nothing else.

export type ThemePart = "all" | "colors" | "type";

/** A theme is a flat map of settings that belong to the look: font, colours, sizes, radius. */
export type Theme = Record<string, string>;

const COLOR_SUFFIX = ["Color", "Ink", "Bg", "Tint"];
const COLOR_KEYS = new Set([
  "palette", "theme", "bgColor", "accentColor", "inkColor", "badgeColor", "lineColor", "panelColor",
  "softColor", "linkColor", "stripBg", "stripInk", "headerBg", "headerInk", "footerBg", "footerInk",
  "btnBg", "btnInk", "btnHoverBg", "priceNow", "priceWas", "offBg", "offInk", "ratingInk", "cardBg",
  "cardBorder", "inputBg", "inputInk", "inputBorder", "shadowInk", "demobadgeInk", "trustInk", "faqInk",
  "stickyBg", "btnHoverColor", "badgeColor2",
]);
const TYPE_KEYS = new Set(["font", "fontSize", "radius", "buttonSize", "buttonRadius", "containerWidth"]);

function isColorKey(key: string): boolean {
  if (COLOR_KEYS.has(key)) return true;
  // Anything the page gained later that ends in one of the colour words is still a colour.
  return COLOR_SUFFIX.some((suffix) => key.endsWith(suffix));
}

function isTypeKey(key: string): boolean {
  if (TYPE_KEYS.has(key)) return true;
  return /(Size|Weight|LineHeight|Spacing)$/.test(key);
}

/** Which settings belong to the look. Layout, words and product facts never do. */
export function inTheme(key: string, part: ThemePart = "all"): boolean {
  if (part === "colors") return isColorKey(key);
  if (part === "type") return isTypeKey(key) && !isColorKey(key);
  return isColorKey(key) || isTypeKey(key);
}

/** The theme inside a settings record, and nothing else. */
export function pickTheme(values: Record<string, unknown>, part: ThemePart = "all"): Theme {
  const out: Theme = {};
  for (const [key, value] of Object.entries(values)) {
    if (!inTheme(key, part)) continue;
    if (typeof value === "string") out[key] = value;
    else if (typeof value === "number") out[key] = String(value);
  }
  return out;
}

/**
 * A theme laid over a page's own settings. Keys the page does not have are still applied when they
 * are theme keys — a page missing a colour is exactly the page that needs one — while anything that
 * is not part of the look is refused, so a pasted settings object cannot rewrite the copy.
 */
export function applyTheme(values: Record<string, unknown>, theme: Theme): Record<string, unknown> {
  const out = { ...values };
  for (const [key, value] of Object.entries(theme)) {
    if (!inTheme(key)) continue;
    out[key] = value;
  }
  return out;
}

/** One line a person can read before applying: which font, which palette, how big the text. */
export function themeLabel(theme: Theme): string {
  const parts: string[] = [];
  if (theme.font) parts.push(`خط ${theme.font}`);
  if (theme.palette) parts.push(`لون ${theme.palette}`);
  if (theme.fontSize) parts.push(`حجم ${theme.fontSize}`);
  if (theme.radius) parts.push(`زوايا ${theme.radius}`);
  const colours = Object.keys(theme).filter((key) => isColorKey(key) && !["palette", "theme"].includes(key)).length;
  if (colours) parts.push(`${colours} لون`);
  return parts.length ? parts.join(" · ") : "ثيم فاضي";
}

/** Parsing what was pasted: a theme object, or a whole settings object with a theme inside it. */
export function parseTheme(text: string): { ok: true; theme: Theme } | { ok: false; message: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: "النص مش JSON صالح — انسخي الثيم من المحرر تاني." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, message: "الثيم لازم يكون كائن JSON." };
  }
  const theme = pickTheme(parsed as Record<string, unknown>);
  if (!Object.keys(theme).length) return { ok: false, message: "مفيش أي إعداد شكل في النص ده." };
  return { ok: true, theme };
}
