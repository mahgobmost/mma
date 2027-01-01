// lib/theme/tokens.ts
//
// One theme object + a flat overrides map  ->  every colour, type value and CSS
// variable the storefront paints with.
//
// Override keys are namespaced so the editor can expose all 82 colours and 19
// type levels without breaking the 20 legacy keys the app already saves:
//
//   "accent": "#0f6b4f"                     legacy, still works
//   "h1Size": 72                            legacy, still works
//   "color.card.title": "#101010"           any of the 82 element colours
//   "type.h1.sizeMobile": 56                any of the 19 levels x 8 fields
//   "layout.gridGap": 16                    layout
//   "section.hero.scheme": "scheme-2"       per section
//
// Nothing here writes to the database. Persistence lives in useThemeDraft.ts.

export type Theme = {
  id: string; name: string; note: string;
  ink: string; muted: string; line: string; paper: string; card: string; soft: string;
  accent: string; accentInk: string;
  radius: number; gutter: number; maxWidth: number;
  font: string; fontDisplay: string;
  h1: { size: number; line: number; weight: number; letter: string };
  h2: { size: number; line: number; weight: number; letter?: string };
  h3?: TypeLevel; h4?: TypeLevel; h5?: TypeLevel; h6?: TypeLevel;
  label: { size: number; weight: number; letter: string; transform: string };
  body: { size: number; line: number };
  header: "thin" | "centered" | "band";
  hero: "band" | "split" | "mosaic" | "reverse";
  button: { radius: number; weight: number; transform: string };
  grid: { ratio: string; min: number };
  responsive?: { h1Mobile: number };
};
type TypeLevel = { size: number; line: number; weight: number; letter?: string; transform?: string };

export type Overrides = Record<string, string | number>;
export type Tokens = Record<string, string>;

const HEX = /^#[0-9a-fA-F]{3,8}$/;
const RATIO = /^\d+\s*\/\s*\d+$/;

// ------------------------------------------------------------------ colour helpers
function hx(h: string): [number, number, number] {
  let s = h.replace("#", "");
  if (s.length === 3) s = s.split("").map((c) => c + c).join("");
  return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
}
const toHex = (c: number[]) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const mix = (a: string, b: string, p: number) => {
  const A = hx(a), B = hx(b);
  return toHex([A[0] + (B[0] - A[0]) * p, A[1] + (B[1] - A[1]) * p, A[2] + (B[2] - A[2]) * p]);
};
const shade = (c: string, p: number) => mix(c, p < 0 ? "#000000" : "#ffffff", Math.abs(p));

/** WCAG relative luminance — used only to pick a readable accent-ink, never to guess */
function lum(h: string) {
  const [r = 0, g = 0, b = 0] = hx(h).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const la = lum(a), lb = lum(b);
  const hi = Math.max(la, lb), lo = Math.min(la, lb);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

// ------------------------------------------------------------------ legacy ranges
// h1Size cap raised 96 -> 136: the six existing presets ship 128 and 128 is a
// deliberate design value; the store clamps it with clamp() at render time.
export const OVERRIDE_RANGES: Record<string, { min?: number; max?: number; kind: "color" | "number" | "ratio" | "font" }> = {
  ink: { kind: "color" }, muted: { kind: "color" }, line: { kind: "color" },
  paper: { kind: "color" }, card: { kind: "color" }, soft: { kind: "color" },
  accent: { kind: "color" }, accentInk: { kind: "color" },
  radius: { kind: "number", min: 0, max: 60 },
  gutter: { kind: "number", min: 0, max: 80 },
  maxWidth: { kind: "number", min: 720, max: 1920 },
  h1Size: { kind: "number", min: 18, max: 136 },
  h1Weight: { kind: "number", min: 300, max: 900 },
  bodySize: { kind: "number", min: 12, max: 24 },
  bodyLine: { kind: "number", min: 1.2, max: 2.6 },
  btnRadius: { kind: "number", min: 0, max: 999 },
  btnWeight: { kind: "number", min: 400, max: 900 },
  gridRatio: { kind: "ratio" },
  gridMin: { kind: "number", min: 160, max: 420 },
  font: { kind: "font" },
  // The face for titles, prices and the wordmark. It was in the theme object and in every preset but not
  // in this map, so a saved title face was dropped on the way in — the shop kept the preset's display face
  // while the screen showed the new one.
  fontDisplay: { kind: "font" },
};

/** the 20 legacy overrides applied to the base theme (same contract as the old `c`) */
export function applyOverrides(base: Theme, overrides?: Overrides | null): Theme {
  if (!overrides) return base;
  const t: Theme = { ...base, h1: { ...base.h1 }, h2: { ...base.h2 }, label: { ...base.label },
    body: { ...base.body }, button: { ...base.button }, grid: { ...base.grid } };
  for (const [key, rule] of Object.entries(OVERRIDE_RANGES)) {
    const raw = overrides[key];
    if (raw === undefined || raw === null || raw === "") continue;
    if (rule.kind === "color") { if (typeof raw === "string" && HEX.test(raw)) (t as any)[key] = raw; continue; }
    if (rule.kind === "ratio") { if (typeof raw === "string" && RATIO.test(raw)) t.grid = { ...t.grid, ratio: raw }; continue; }
    if (rule.kind === "font") {
      if (typeof raw === "string" && raw.trim().length >= 3) {
        if (key === "fontDisplay") t.fontDisplay = raw.trim();
        else t.font = raw.trim();
      }
      continue;
    }
    const n = Number(raw);
    if (!Number.isFinite(n) || n < (rule.min ?? -Infinity) || n > (rule.max ?? Infinity)) continue;
    if (key === "radius") t.radius = Math.round(n);
    else if (key === "gutter") t.gutter = Math.round(n);
    else if (key === "maxWidth") t.maxWidth = Math.round(n);
    else if (key === "h1Size") t.h1 = { ...t.h1, size: Math.round(n) };
    else if (key === "h1Weight") t.h1 = { ...t.h1, weight: Math.round(n / 100) * 100 };
    else if (key === "bodySize") t.body = { ...t.body, size: Math.round(n) };
    else if (key === "bodyLine") t.body = { ...t.body, line: Math.round(n * 100) / 100 };
    else if (key === "btnRadius") t.button = { ...t.button, radius: Math.round(n) };
    else if (key === "btnWeight") t.button = { ...t.button, weight: Math.round(n / 100) * 100 };
    else if (key === "gridMin") t.grid = { ...t.grid, min: Math.round(n) };
  }
  // The element names the editor uses reach the theme itself, not only the token map: the storefront
  // paints the page background and the text colour from `theme.paper` / `theme.ink` as well as from the
  // variables, so a colour stored under `color.page.bg` has to move both or the page keeps the old one.
  const ELEMENT_TO_FIELD: Record<string, keyof Theme> = {
    "color.page.bg": "paper",
    "color.page.fg": "ink",
    "color.page.muted": "muted",
    "color.page.border": "line",
    "color.card.bg": "card",
    "color.card.media": "soft",
    // الشريط مش الأكسنت: الحقل ده بيكتب متغيّر الشريط لوحده (شوف `--st-announce-bg`).
    "color.button.primary.bg": "accent",
    "color.button.primary.fg": "accentInk",
    "color.hero.cta.bg": "accent",
    "color.hero.cta.fg": "accentInk",
  };
  for (const [key, field] of Object.entries(ELEMENT_TO_FIELD)) {
    const raw = overrides[key];
    if (typeof raw === "string" && HEX.test(raw)) (t as unknown as Record<string, string>)[field] = raw;
  }
  return t;
}

// ------------------------------------------------------------------ the 82 tokens
/** every colour the storefront paints, derived from the theme's 8 base colours */
export function defaultTokens(t: Theme): Tokens {
  const P = t.paper, C = t.card, S = t.soft;
  const ink = t.ink, muted = t.muted, line = t.line, acc = t.accent, accInk = t.accentInk;
  const SEM = { success: "#1a7f4b", error: "#b42318", warn: "#b25e09", info: "#175cd3" };
  const v: Tokens = {
    "page.bg": P, "page.fg": ink, "page.muted": muted, "page.border": line,
    "header.bg": C, "header.fg": ink, "header.icon": ink, "header.border": line, "header.scrim": "#0b0f14",
    "nav.fg": ink, "nav.hover": acc,
    "announce.bg": acc, "announce.fg": accInk,
    "hero.bg": P, "hero.title": ink, "hero.body": muted,
    "hero.cta.bg": acc, "hero.cta.fg": accInk, "hero.cta.hover": shade(acc, -0.22),
    "hero.overlay": mix(ink, "#000000", 0.35),
    "card.bg": C, "card.media": S, "card.title": ink, "card.sub": muted, "card.price": ink,
    "card.priceWas": muted, "card.border": line, "card.hoverBorder": acc,
    "card.quickAdd.bg": acc, "card.quickAdd.fg": accInk, "card.quickAdd.hover": shade(acc, -0.18),
    "card.rating": ink, "card.ratingMuted": muted,
    "badge.bg": acc, "badge.fg": accInk,
    "product.bg": P, "product.title": ink, "product.price": ink, "product.body": muted,
    "product.buy.bg": acc, "product.buy.fg": accInk, "product.buy.hover": shade(acc, -0.22),
    "product.opt.bg": C, "product.opt.fg": ink, "product.opt.border": line,
    "product.opt.selBg": acc, "product.opt.selFg": accInk,
    "cart.bg": P, "cart.row": C, "cart.total": ink,
    "cart.checkout.bg": acc, "cart.checkout.fg": accInk,
    "button.primary.bg": acc, "button.primary.fg": accInk,
    "button.secondary.bg": C, "button.secondary.fg": ink, "button.secondary.border": line,
    "button.disabled.bg": mix(P, ink, 0.08), "button.disabled.fg": muted,
    "field.bg": C, "field.fg": ink, "field.border": line, "field.focus": acc,
    "field.error": SEM.error, "field.placeholder": muted,
    "footer.bg": S, "footer.fg": ink, "footer.heading": muted, "footer.linkHover": acc, "footer.border": line,
    "state.empty.bg": S, "state.empty.fg": muted,
    "state.skeleton.bg": mix(P, ink, 0.07), "state.skeleton.shine": mix(P, ink, 0.13),
  };
  for (const [k, fg] of Object.entries(SEM)) {
    v[`alert.${k}.fg`] = fg;
    v[`alert.${k}.bg`] = mix(P, fg, 0.10);
  }
  return v;
}

/** defaults + any `color.*` overrides */
export function resolveTokens(t: Theme, overrides?: Overrides | null): Tokens {
  const tokens = defaultTokens(t);
  if (!overrides) return tokens;
  for (const [k, val] of Object.entries(overrides)) {
    if (!k.startsWith("color.")) continue;
    const key = k.slice(6);
    if (typeof val === "string" && HEX.test(val) && key in tokens) tokens[key] = val;
  }
  return tokens;
}

// ------------------------------------------------------------------ typography
export type TypeField = "family" | "sizeDesktop" | "sizeMobile" | "weight" | "letterSpacing" | "lineHeight" | "transform" | "style";
export type TypeSpec = Record<TypeField, string | number>;

export const TYPE_LEVELS = ["h1", "h2", "h3", "h4", "h5", "h6", "body", "caption", "button", "label", "price",
  "header.brand", "header.nav", "badge", "footer.heading", "footer.link", "field.input", "cart.total", "announce"] as const;

export function defaultType(t: Theme): Record<string, TypeSpec> {
  const disp = t.fontDisplay, body = t.font;
  const lv = (family: string, weight: number, sizeDesktop: number, sizeMobile: number,
              letterSpacing: string, lineHeight: number, transform = "none", style = "normal"): TypeSpec =>
    ({ family, weight, sizeDesktop, sizeMobile, letterSpacing, lineHeight, transform, style });
  const h1m = t.responsive?.h1Mobile ?? Math.min(t.h1.size, 64);
  return {
    h1: lv(disp, t.h1.weight, t.h1.size, h1m, t.h1.letter, t.h1.line),
    h2: lv(disp, t.h2.weight, t.h2.size, Math.max(18, Math.round(t.h2.size * 0.82)), t.h2.letter ?? "0", t.h2.line),
    h3: lv(disp, t.h3?.weight ?? 700, t.h3?.size ?? 26, Math.max(14, Math.round((t.h3?.size ?? 26) * 0.86)), t.h3?.letter ?? "0", t.h3?.line ?? 1.2, t.h3?.transform ?? "none"),
    h4: lv(disp, t.h4?.weight ?? 600, t.h4?.size ?? 21, Math.max(13, Math.round((t.h4?.size ?? 21) * 0.94)), t.h4?.letter ?? "0", t.h4?.line ?? 1.28, t.h4?.transform ?? "none"),
    h5: lv(disp, t.h5?.weight ?? 600, t.h5?.size ?? 17, Math.max(12, Math.round((t.h5?.size ?? 17) * 0.96)), t.h5?.letter ?? "0", t.h5?.line ?? 1.35, t.h5?.transform ?? "none"),
    h6: lv(disp, t.h6?.weight ?? 700, t.h6?.size ?? 14, t.h6?.size ?? 14, t.h6?.letter ?? "0.06em", t.h6?.line ?? 1.4, t.h6?.transform ?? "uppercase"),
    body: lv(body, 400, t.body.size, t.body.size, "0", t.body.line),
    caption: lv(body, 400, Math.max(11, t.body.size - 3), Math.max(11, t.body.size - 3), "0", 1.5),
    button: lv(disp, t.button.weight, 15, 15, "0", 1.2, t.button.transform),
    label: lv(disp, t.label.weight, t.label.size, t.label.size, t.label.letter, 1.2, t.label.transform),
    price: lv(disp, 800, t.body.size + 1, t.body.size, "0", 1.2),
    "header.brand": lv(disp, 700, 17, 15, "0.12em", 1.0, "uppercase"),
    "header.nav": lv(disp, 700, 10, 10, "0.08em", 1.0, "uppercase"),
    badge: lv(disp, 800, 11, 10, "0.06em", 1.0, "uppercase"),
    "footer.heading": lv(disp, 700, 11, 11, "0.10em", 1.0, "uppercase"),
    "footer.link": lv(body, 400, 14, 13, "0", t.body.line),
    "field.input": lv(body, 400, 16, 16, "0", t.body.line),
    "cart.total": lv(disp, 800, t.body.size + 3, t.body.size + 1, "0", 1.2),
    announce: lv(disp, 700, 10, 10, "0.14em", 1.5, "uppercase"),
  };
}

const NUMERIC_TYPE_FIELDS: TypeField[] = ["sizeDesktop", "sizeMobile", "weight", "lineHeight"];

export function resolveType(t: Theme, overrides?: Overrides | null) {
  const type = defaultType(t);
  if (!overrides) return type;
  for (const [k, val] of Object.entries(overrides)) {
    if (!k.startsWith("type.")) continue;
    const [, level, field] = k.split(".");
    if (!level || !field || !type[level] || !(field in type[level]!)) continue;
    const slot = type[level]!;
    const isNum = NUMERIC_TYPE_FIELDS.includes(field as TypeField);
    if (isNum) {
      const n = Number(val);
      if (!Number.isFinite(n)) continue;
      if (field === "sizeDesktop" && (n < 8 || n > 160)) continue;
      if (field === "sizeMobile" && (n < 8 || n > 96)) continue;
      if (field === "weight" && (n < 100 || n > 900)) continue;
      if (field === "lineHeight" && (n < 0.8 || n > 3)) continue;
      slot[field as TypeField] = n;
    } else if (typeof val === "string" && val.length <= 200) {
      slot[field as TypeField] = val;
    }
  }
  return type;
}

import { motionVars, resolveMotion } from "./motion";

// ------------------------------------------------------------------ layout + sections
export type Layout = {
  pageWidth: number; gutter: number; sectionPaddingTop: number; sectionPaddingBottom: number;
  gridGap: number; columnsDesktop: number; columnsMobile: number;
  radius: number; buttonRadius: number; shadow: string;
};

export function defaultLayout(t: Theme): Layout {
  const inner = t.maxWidth - 2 * t.gutter;
  return {
    pageWidth: t.maxWidth, gutter: t.gutter,
    sectionPaddingTop: 72, sectionPaddingBottom: 72,
    gridGap: 12,
    columnsDesktop: Math.max(1, Math.min(6, Math.round(inner / Math.max(1, t.grid.min)))),
    columnsMobile: 1,
    radius: t.radius, buttonRadius: t.button.radius, shadow: "0 1px 3px rgba(16,24,40,.06)",
  };
}

const LAYOUT_LIMITS: Record<keyof Layout, [number, number] | null> = {
  pageWidth: [720, 1920], gutter: [0, 80], sectionPaddingTop: [0, 160], sectionPaddingBottom: [0, 160],
  gridGap: [0, 48], columnsDesktop: [1, 6], columnsMobile: [1, 2],
  radius: [0, 60], buttonRadius: [0, 999], shadow: null,
};

export function resolveLayout(t: Theme, overrides?: Overrides | null): Layout {
  const l = defaultLayout(t);
  if (!overrides) return l;
  for (const [k, val] of Object.entries(overrides)) {
    if (!k.startsWith("layout.")) continue;
    const key = k.slice(7) as keyof Layout;
    if (!(key in l)) continue;
    const lim = LAYOUT_LIMITS[key];
    if (!lim) { if (typeof val === "string") (l as any)[key] = val; continue; }
    const n = Number(val);
    if (Number.isFinite(n) && n >= lim[0] && n <= lim[1]) (l as any)[key] = Math.round(n);
  }
  return l;
}

// ------------------------------------------------------------------ CSS
export function toCssVars(t: Theme, tokens: Tokens, layout: Layout, type?: Record<string, TypeSpec>, base?: Theme, overrides?: Overrides | null): Record<string, string> {
  const vars: Record<string, string> = {
    "--st-display": t.fontDisplay, "--st-body": t.font, "--st-num": t.fontDisplay,
    "--st-ink": t.ink, "--st-muted": t.muted, "--st-line": t.line,
    "--st-paper": t.paper, "--st-card": t.card,
    // never emitted before: every var(--st-soft) silently fell back to #fdf2f5
    "--st-soft": t.soft,
    "--st-accent": t.accent, "--st-accent-ink": t.accentInk,
    // الشريط ليه متغيّره: كان بيقرا `--st-accent` مباشرة، فتغيير لون الأكسنت بيغيّر شريط الإعلان معاه،
    // والعكس — تغيير لون الشريط بيعيد تلوين كل زرار. الاتنين إعدادين مختلفين عند التاجر.
    // الافتراضي من البرِسِت (`base`) مش من الأكسنت المعدّل: لو أخدناه من `t.accent`، أي تعديل على الأكسنت
    // بيسحب الشريط معاه ويرجعنا لنفس العطل.
    "--st-announce-bg": (base ?? t).accent, "--st-announce-fg": (base ?? t).accentInk,
    "--st-radius": `${layout.radius}px`, "--st-max": `${layout.pageWidth}px`,
    "--st-gutter": `${layout.gutter}px`,
    "--st-btn-radius": `${layout.buttonRadius}px`,
    "--st-grid-min": `${t.grid.min}px`, "--st-grid-ratio": t.grid.ratio,
    "--st-grid-gap": `${layout.gridGap}px`,
    "--st-cols-desktop": String(layout.columnsDesktop),
    "--st-cols-mobile": String(layout.columnsMobile),
    "--st-section-pad": `${layout.sectionPaddingTop}px`,
    "--st-h1": `${t.h1.size}px`,
    "--st-h1-mobile": `${t.responsive?.h1Mobile ?? Math.min(t.h1.size, 64)}px`,
    "--st-h1-weight": String(t.h1.weight),
    "--st-h1-line": String(t.h1.line),
    "--st-h1-letter": t.h1.letter,
    "--st-h2": `${t.h2.size}px`,
    "--st-body-size": `${t.body.size}px`,
    "--st-body-line": String(t.body.line),
    "--st-btn-weight": String(t.button.weight),
  };
  // الخطوط بتنزل من `type` مش من `t.h1`.
  //
  // العطل المقيس: المحرّر بيحفظ `type.h1.sizeDesktop: 88` و`type.h1.weight: 800` و`type.h1.family:
  // Alexandria`، و`resolveType` بيطبّقهم على `resolved.type` — بس المتغيّرات اللي الستور بيرسم بيها
  // (`--st-h1`, `--st-h1-weight`, `--st-display`) كانت بتتبني من `theme.h1` و`theme.fontDisplay`، أي من
  // البرِسِت. فالألوان بتنزل (عندها جسر `BRIDGE`) والخطوط لأ، والمحرّر بيعرض 88/800 والمتجر 78/400.
  if (type) {
    const px = (n: string | number) => `${n}px`;
    const str = (v: string | number) => String(v);
    const h1 = type.h1, h2 = type.h2, label = type.label, body = type.body, btn = type.button;
    if (h1) {
      vars["--st-h1"] = px(h1.sizeDesktop);
      vars["--st-h1-mobile"] = px(h1.sizeMobile);
      vars["--st-h1-weight"] = String(h1.weight);
      vars["--st-h1-line"] = String(h1.lineHeight);
      vars["--st-h1-letter"] = str(h1.letterSpacing);
      vars["--st-display"] = str(h1.family);
      vars["--st-num"] = str(h1.family);
    }
    if (h2) {
      vars["--st-h2"] = px(h2.sizeDesktop);
      vars["--st-h2-weight"] = String(h2.weight);
      vars["--st-h2-line"] = String(h2.lineHeight);
    }
    if (label) {
      vars["--st-label-size"] = px(label.sizeDesktop);
      vars["--st-label-weight"] = String(label.weight);
      vars["--st-label-letter"] = str(label.letterSpacing);
      vars["--st-label-transform"] = str(label.transform);
    }
    if (body) {
      vars["--st-body-size"] = px(body.sizeDesktop);
      vars["--st-body-line"] = String(body.lineHeight);
      vars["--st-body"] = str(body.family);
    }
    if (btn) vars["--st-btn-weight"] = String(btn.weight);
  }

  // schemes and sections, so a section can read its own palette
  for (const [sid, sc] of Object.entries(defaultSchemes(t))) {
    for (const [role, val] of Object.entries(sc)) vars[`--st-${sid}-${role}`] = val;
  }
  // every element colour as its own variable, so any literal in the CSS can be replaced
  for (const [key, val] of Object.entries(tokens)) {
    // `announce.*` مستثنى: التوكنز بتشتقّه من الأكسنت، ولو كتبناه هنا بيرجّع الشريط يتبع الأكسنت تاني.
    if (key === "announce.bg" || key === "announce.fg") continue;
    vars["--st-" + key.replace(/\./g, "-")] = val;
  }
  // The storefront paints with a handful of core variables (`--st-accent`, `--st-paper`, `--st-ink`…).
  // The editor speaks in element names (`color.announce.bg`). Without this bridge a merchant changes the
  // announcement colour, the value is stored, and the shop looks exactly the same — which is the defect
  // that made the whole editor read as decoration. Each element that means one of the core colours also
  // writes that colour, and the later assignment wins because it comes after the defaults.
  const BRIDGE: Record<string, string> = {
    "color.page.bg": "--st-paper",
    "color.page.fg": "--st-ink",
    "color.page.muted": "--st-muted",
    "color.page.border": "--st-line",
    "color.card.bg": "--st-card",
    "color.card.media": "--st-soft",
    "color.card.title": "--st-ink",
    "color.card.sub": "--st-muted",
    "color.card.border": "--st-line",
    "color.announce.bg": "--st-announce-bg",
    "color.announce.fg": "--st-announce-ink",
    "color.button.primary.bg": "--st-accent",
    "color.button.primary.fg": "--st-accent-ink",
    "color.hero.cta.bg": "--st-accent",
    "color.hero.cta.fg": "--st-accent-ink",
    "color.footer.bg": "--st-card",
    "color.field.border": "--st-line",
  };
  for (const [key, target] of Object.entries(BRIDGE)) {
    // الشريط بيتكتب بس لما التاجر يختار لونه بنفسه: التوكنز بتشتقّه من الأكسنت، فلو كتبناه دايمًا
    // رجع يتبع الأكسنت وكأننا ماعملناش حاجة.
    if (key.startsWith("color.announce.") && !(overrides && key in overrides)) continue;
    // مفاتيح التوكنز من غير البادئة (`announce.bg`)، وخريطة الجسر بأسماء المحرّر (`color.announce.bg`).
    // القراءة المباشرة كانت بترجع undefined، يعني الجسر كله ماكانش بيشتغل ولا مرة.
    const value = tokens[key] ?? tokens[key.replace(/^color\./, "")];
    if (typeof value === "string" && HEX.test(value)) vars[target] = value;
  }
  return vars;
}

export function cssVarsAsStyle(vars: Record<string, string>): Record<string, string> {
  return vars;
}


// ------------------------------------------------------------------ colour schemes + sections
export type Scheme = { background: string; text: string; buttonBg: string; buttonText: string; secondaryBg: string; secondaryText: string };
export type SectionSettings = { scheme: string; hidden: boolean; order: number; paddingTop: number; paddingBottom: number };

export const SCHEME_IDS = ["scheme-1", "scheme-2", "scheme-3", "scheme-4"] as const;
export const SCHEME_LABELS: Record<string, string> = { "scheme-1": "الأساسي", "scheme-2": "معاكس", "scheme-3": "ناعم", "scheme-4": "أكسنت" };
export const SECTION_KEYS = ["announce", "header", "hero", "products", "featured", "categories", "reviews", "trust", "faq", "footer"] as const;

export function defaultSchemes(t: Theme): Record<string, Scheme> {
  return {
    "scheme-1": { background: t.paper, text: t.ink, buttonBg: t.accent, buttonText: t.accentInk, secondaryBg: t.card, secondaryText: t.ink },
    "scheme-2": { background: t.ink, text: t.paper, buttonBg: t.paper, buttonText: t.ink, secondaryBg: mix(t.ink, t.paper, 0.10), secondaryText: t.paper },
    "scheme-3": { background: t.soft, text: t.ink, buttonBg: t.accent, buttonText: t.accentInk, secondaryBg: t.card, secondaryText: t.ink },
    "scheme-4": { background: t.accent, text: t.accentInk, buttonBg: t.accentInk, buttonText: t.accent, secondaryBg: shade(t.accent, lum(t.accentInk) > lum(t.accent) ? -0.14 : 0.14), secondaryText: t.accentInk },
  };
}

export function resolveSchemes(t: Theme, overrides?: Overrides | null): Record<string, Scheme> {
  const out = defaultSchemes(t);
  if (overrides) {
    for (const [k, val] of Object.entries(overrides)) {
      if (!k.startsWith("scheme.")) continue;
      const [, id, role] = k.split(".");
      if (!id || !role || !out[id] || !(role in out[id]!)) continue;
      if (typeof val === "string" && HEX.test(val)) (out[id] as any)[role] = val;
    }
  }
  // readable text on every scheme: if a merchant picks a text colour that cannot be
  // read on its background, nudge it — the store never ships an unreadable scheme
  for (const s of Object.values(out)) {
    for (const [fg, bg] of [["text", "background"], ["buttonText", "buttonBg"], ["secondaryText", "secondaryBg"]] as const) {
      if (contrast(s[fg], s[bg]) < 4.5) {
        const target = lum(s[bg]) > 0.35 ? "#000000" : "#ffffff";
        for (let i = 1; i <= 60; i++) {
          const cand = mix(s[fg], target, i / 60);
          if (contrast(cand, s[bg]) >= 4.5) { (s as any)[fg] = cand; break; }
        }
      }
    }
  }
  return out;
}

export function defaultSections(): Record<string, SectionSettings> {
  const out: Record<string, SectionSettings> = {};
  SECTION_KEYS.forEach((k, i) => {
    out[k] = {
      scheme: k === "announce" ? "scheme-4" : k === "footer" ? "scheme-3" : "scheme-1",
      hidden: k === "featured" || k === "categories",
      order: i + 1,
      paddingTop: k === "header" || k === "hero" ? 0 : 64,
      paddingBottom: k === "header" || k === "hero" ? 0 : 64,
    };
  });
  return out;
}

export function resolveSections(overrides?: Overrides | null): Record<string, SectionSettings> {
  const out = defaultSections();
  if (!overrides) return out;
  for (const [k, val] of Object.entries(overrides)) {
    if (!k.startsWith("section.")) continue;
    const [, id, field] = k.split(".");
    if (!id || !field) continue;
    const slot = out[id];
    if (!slot) continue;
    if (field === "hidden") slot.hidden = String(val) === "true";
    else if (field === "scheme" && typeof val === "string") slot.scheme = val;
    else if (field === "order" || field === "paddingTop" || field === "paddingBottom") {
      const n = Number(val);
      if (Number.isFinite(n)) (slot as any)[field] = Math.round(n);
    }
  }
  return out;
}

/** everything the store needs in one call */
export function resolveTheme(base: Theme, overrides?: Overrides | null) {
  const theme = applyOverrides(base, overrides);
  const tokens = resolveTokens(theme, overrides);
  const type = resolveType(theme, overrides);
  const layout = resolveLayout(theme, overrides);
  const schemes = resolveSchemes(theme, overrides);
  const sections = resolveSections(overrides);
  const motion = resolveMotion(overrides);
  return { theme, tokens, type, layout, schemes, sections, motion, vars: { ...toCssVars(theme, tokens, layout, type, base, overrides), ...motionVars(motion) } };
}
