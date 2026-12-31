// Changing one element on the page, not the whole style.
//
// The page's settings move a whole family at once — every heading, every button. A merchant who wants
// this heading bigger, this button in another colour and this line a little lower has no control for
// it. These are per-element overrides: a small map of element key to the few properties that make
// sense for it, turned into one scoped rule per element.
//
// Every value is checked before it reaches a stylesheet. A settings object that came from a browser,
// a shared theme or a paste is not trusted to write CSS.

export type ElementStyle = {
  size?: string;
  weight?: string;
  color?: string;
  align?: string;
  marginTop?: string;
  marginBottom?: string;
  /** Space on the leading and trailing side of the element: what moves it across the page. */
  marginInlineStart?: string;
  marginInlineEnd?: string;
  /** How wide the element is allowed to be, so a long headline can sit narrower than the page. */
  maxWidth?: string;
  letterSpacing?: string;
};

export type ElementStyles = Record<string, ElementStyle>;

/** The elements a person can pick. The key is what is stored; the selector is what the page has. */
export const ELEMENT_SLOTS: Array<{ key: string; label: string; selector: string }> = [
  { key: "h1", label: "العنوان الكبير", selector: "h1" },
  { key: "sub", label: "السطر تحت العنوان", selector: ".sub" },
  { key: "btn", label: "الزرار", selector: ".btn" },
  { key: "now", label: "السعر", selector: ".now" },
  { key: "was", label: "السعر القديم", selector: ".was" },
  { key: "badges", label: "سطر الضمانات", selector: ".badges li" },
  { key: "h2", label: "عناوين الأقسام", selector: "h2" },
  { key: "body", label: "النص العادي", selector: "p" },
];

const BY_KEY = new Map(ELEMENT_SLOTS.map((slot) => [slot.key, slot]));

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const LENGTH = /^\d{1,3}(?:\.\d{1,2})?(?:px|rem|em|%)$/;
const WEIGHT = /^[1-9]00$/;
const ALIGN = new Set(["right", "left", "center", "justify"]);

/** A colour, a length, a weight or an alignment — or nothing at all. */
export function cleanValue(property: keyof ElementStyle, raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  if (property === "color") return HEX.test(value) ? value : null;
  if (property === "weight") return WEIGHT.test(value) ? value : null;
  if (property === "align") return ALIGN.has(value) ? value : null;
  // A width may also be the word that means "no limit"; the margins and the sizes are lengths.
  if (property === "maxWidth" && value === "none") return value;
  return LENGTH.test(value) ? value : null;
}

/** What is stored: only known elements, only valid values, and nothing empty. */
export function cleanElementStyles(raw: unknown): ElementStyles {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: ElementStyles = {};
  for (const [key, style] of Object.entries(raw as Record<string, unknown>)) {
    if (!BY_KEY.has(key) || !style || typeof style !== "object") continue;
    const clean: ElementStyle = {};
    for (const property of ["size", "weight", "color", "align", "marginTop", "marginBottom", "marginInlineStart", "marginInlineEnd", "maxWidth", "letterSpacing"] as const) {
      const value = cleanValue(property, (style as Record<string, unknown>)[property]);
      if (value) clean[property] = value;
    }
    if (Object.keys(clean).length) out[key] = clean;
  }
  return out;
}

/** One element's style, replaced by the patch that was just made in the editor. */
export function setElementStyle(styles: ElementStyles, key: string, patch: ElementStyle): ElementStyles {
  if (!BY_KEY.has(key)) return styles;
  const next = { ...styles };
  const merged: ElementStyle = { ...(styles[key] ?? {}), ...patch };
  for (const property of Object.keys(merged) as Array<keyof ElementStyle>) {
    if (!cleanValue(property, merged[property])) delete merged[property];
  }
  if (Object.keys(merged).length) next[key] = merged;
  else delete next[key];
  return cleanElementStyles(next);
}

/** The stylesheet for the overrides, one rule per element, and empty text when there are none. */
export function cssForElementStyles(styles: ElementStyles): string {
  const clean = cleanElementStyles(styles);
  const rules: string[] = [];
  for (const [key, style] of Object.entries(clean)) {
    const slot = BY_KEY.get(key);
    if (!slot) continue;
    const declarations: string[] = [];
    if (style.size) declarations.push(`font-size:${style.size}`);
    if (style.weight) declarations.push(`font-weight:${style.weight}`);
    if (style.color) declarations.push(`color:${style.color}`);
    if (style.align) declarations.push(`text-align:${style.align}`);
    if (style.marginTop) declarations.push(`margin-top:${style.marginTop}`);
    if (style.marginBottom) declarations.push(`margin-bottom:${style.marginBottom}`);
    if (style.marginInlineStart) declarations.push(`margin-inline-start:${style.marginInlineStart}`);
    if (style.marginInlineEnd) declarations.push(`margin-inline-end:${style.marginInlineEnd}`);
    if (style.maxWidth) declarations.push(`max-width:${style.maxWidth}`);
    if (style.letterSpacing) declarations.push(`letter-spacing:${style.letterSpacing}`);
    if (declarations.length) rules.push(`${slot.selector}{${declarations.join(";")}}`);
  }
  return rules.join("");
}

/**
 * The overrides as they arrive from the editor or from a stored page: a JSON string in a settings
 * record, or an object. Anything else is nothing, not an error — a page must still render.
 */
export function normalizeElementStylesOption(raw: unknown): ElementStyles {
  if (typeof raw === "string") {
    if (!raw.trim()) return {};
    try {
      return cleanElementStyles(JSON.parse(raw));
    } catch {
      return {};
    }
  }
  return cleanElementStyles(raw);
}

/** One line the editor shows under the controls: what is set on this element right now. */
export function describeElementStyle(style: ElementStyle | undefined): string {
  if (!style || !Object.keys(style).length) return "مفيش تغيير على العنصر ده";
  const bits: string[] = [];
  if (style.size) bits.push(`حجم ${style.size}`);
  if (style.weight) bits.push(`تقل ${style.weight}`);
  if (style.color) bits.push(style.color);
  if (style.align) bits.push(style.align);
  if (style.marginTop) bits.push(`فوق ${style.marginTop}`);
  if (style.marginBottom) bits.push(`تحت ${style.marginBottom}`);
  if (style.marginInlineStart) bits.push(`من الأول ${style.marginInlineStart}`);
  if (style.marginInlineEnd) bits.push(`من الآخر ${style.marginInlineEnd}`);
  if (style.maxWidth) bits.push(`أقصى عرض ${style.maxWidth}`);
  if (style.letterSpacing) bits.push(`تباعد ${style.letterSpacing}`);
  return bits.join(" · ");
}
