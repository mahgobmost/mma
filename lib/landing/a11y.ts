// Contrast is a rule, not a taste.
//
// A text pair below WCAG AA is a shopper on a phone in the sun who cannot read the price, so it
// stops publishing. Everything else — a hairline border, a divider, an icon — only warns: a light
// rule on a white card is a design decision, and blocking it would lock a good page for a taste.
//
// And when the background is a photograph or a gradient, the honest answer is «مش قادر أتحقق»:
// a number invented for an unknown backdrop closes publishing on a page that is fine, which is
// worse than the warning it was meant to be.
import { PALETTES, contrast } from "./options";
import { THEME_CSS } from "./theme";

export type TextSize = "normal" | "large";

/** WCAG AA: 4.5:1 for normal text, 3:1 for large text. */
export function needFor(size: TextSize): number {
  return size === "large" ? 3 : 4.5;
}

/** Large text is 24px, or 18.66px when bold — the rule reads the size and weight it is given. */
export function textSize(sizePx: number, weight: number): TextSize {
  return sizePx >= 24 || (sizePx >= 18.66 && weight >= 700) ? "large" : "normal";
}

/** A colour we can compute with, or null when the page draws something a number cannot describe. */
export function hexOf(value: string | undefined | null): string | null {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return null;
  if (raw === "transparent") return null;
  const short = raw.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/);
  if (short) return `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}`;
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw;
  const rgb = raw.match(/^rgba?\(\s*(\d+)\s*[, ]\s*(\d+)\s*[, ]\s*(\d+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/);
  if (!rgb) return null;
  const alpha = rgb[4];
  // A translucent colour sits on top of whatever is behind it; that backdrop is not in the string.
  if (alpha && alpha !== "1" && alpha !== "100%") return null;
  const to = (v: string | undefined): string => Math.max(0, Math.min(255, Number(v ?? 0))).toString(16).padStart(2, "0");
  return `#${to(rgb[1])}${to(rgb[2])}${to(rgb[3])}`;
}

export type TextPair = {
  /** What the merchant reads in the warning: «نص الصفحة على الخلفية». */
  name: string;
  ink: string | null;
  bg: string | null;
  size: TextSize;
  /** The option that owns each side, so the studio can offer «استخدمه» on the right control. */
  inkField: string;
  bgField: string;
};

export type Issue = {
  pair: string;
  ink: string | null;
  bg: string | null;
  /** null when the colour could not be computed — never a guess. */
  ratio: number | null;
  need: number;
  verdict: "fail" | "unknown";
  inkField: string;
  bgField: string;
  /** The nearest colour of the same hue that clears the line, for «استخدمه». */
  fix: string | null;
};

export type ContrastReport = {
  /** Below AA on text: publishing stops here. */
  blocking: Issue[];
  /** Non-text, or a backdrop a number cannot describe: shown, never enforced. */
  warnings: Issue[];
  /** How many pairs were actually checked, so a report can say what it covered. */
  checked: number;
};

const round = (n: number): number => Math.round(n * 100) / 100;

/** Ratio, or null when either side is something a number cannot describe. */
export function ratioOf(ink: string | null, bg: string | null): number | null {
  if (!ink || !bg) return null;
  return contrast(ink, bg);
}

function channels(hex: string): [number, number, number] {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function toHex(rgb: [number, number, number]): string {
  return `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

function mix(hex: string, target: [number, number, number], t: number): string {
  const [r, g, b] = channels(hex);
  return toHex([r + (target[0] - r) * t, g + (target[1] - g) * t, b + (target[2] - b) * t]);
}

/**
 * The nearest colour to `ink` that clears `need` against `bg`: walk towards black and towards white
 * in the same hue and take the first step that passes, whichever side gets there sooner. One of the
 * two always passes, because every background sits at 4.58:1 or better from one of them.
 */
export function nearestCompliant(ink: string | null, bg: string | null, need: number): string | null {
  const from = hexOf(ink);
  const back = hexOf(bg);
  if (!from || !back) return null;
  if (contrast(from, back) >= need) return from;
  for (let step = 1; step <= 100; step += 1) {
    const t = step / 100;
    const darker = mix(from, [0, 0, 0], t);
    const lighter = mix(from, [255, 255, 255], t);
    const darkOk = contrast(darker, back) >= need;
    const lightOk = contrast(lighter, back) >= need;
    if (darkOk && lightOk) return contrast(darker, back) >= contrast(lighter, back) ? darker : lighter;
    if (darkOk) return darker;
    if (lightOk) return lighter;
  }
  return null;
}

/** Check text pairs. Anything that cannot be computed is reported as unknown, never as a pass. */
export function checkText(pairs: TextPair[]): ContrastReport {
  const blocking: Issue[] = [];
  const warnings: Issue[] = [];
  for (const pair of pairs) {
    const ink = hexOf(pair.ink);
    const bg = hexOf(pair.bg);
    const need = needFor(pair.size);
    const ratio = ratioOf(ink, bg);
    if (ratio === null) {
      warnings.push({ pair: pair.name, ink, bg, ratio: null, need, verdict: "unknown", inkField: pair.inkField, bgField: pair.bgField, fix: null });
      continue;
    }
    if (ratio >= need) continue;
    blocking.push({
      pair: pair.name,
      ink,
      bg,
      ratio: round(ratio),
      need,
      verdict: "fail",
      inkField: pair.inkField,
      bgField: pair.bgField,
      fix: nearestCompliant(ink, bg, need),
    });
  }
  return { blocking, warnings, checked: pairs.length };
}

export type EdgePair = { name: string; ink: string | null; bg: string | null; inkField: string; bgField: string };

/** Borders and dividers: 3:1 is the guideline, and falling short of it only warns. */
export function checkEdges(pairs: EdgePair[]): Issue[] {
  const out: Issue[] = [];
  for (const pair of pairs) {
    const ink = hexOf(pair.ink);
    const bg = hexOf(pair.bg);
    const ratio = ratioOf(ink, bg);
    if (ratio !== null && ratio >= 3) continue;
    out.push({
      pair: pair.name,
      ink,
      bg,
      ratio: ratio === null ? null : round(ratio),
      need: 3,
      verdict: ratio === null ? "unknown" : "fail",
      inkField: pair.inkField,
      bgField: pair.bgField,
      fix: ratio === null ? null : nearestCompliant(ink, bg, 3),
    });
  }
  return out;
}

/** One line a merchant can act on: what failed, how far off, and what to do about it. */
export function describe(issue: Issue): string {
  if (issue.verdict === "unknown") return `${issue.pair}: الخلفية صورة أو تدرّج — مش قادر أتحقق، بصّي عليها بعينك`;
  return `${issue.pair}: ${issue.ratio}:1 والمطلوب ${issue.need}:1${issue.fix ? ` — أقرب لون مطابق ${issue.fix}` : ""}`;
}

/**
 * The colours the page actually draws with, resolved from the merchant's picks and the theme it
 * sits in. `transparent` is not unknown: it is the page background showing through.
 */
export function resolveColours(
  o: Record<string, string | undefined>,
  palette: { bg: string; accent: string; ink: string; badge: string },
  themeVars: string,
): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const m of themeVars.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    const key = m[1];
    const value = m[2];
    if (key && value) vars[key] = value.trim();
  }
  const bg = palette.bg;
  const page = (value: string | undefined, fallback: string): string => {
    const v = (value ?? "").trim();
    if (!v) return fallback;
    return v.toLowerCase() === "transparent" ? bg : v;
  };
  return {
    bg,
    accent: palette.accent,
    ink: palette.ink,
    badge: palette.badge,
    panel: page(o.panelColor, vars.panel ?? "#ffffff"),
    soft: page(o.softColor, vars.soft ?? bg),
    line: page(o.lineColor, vars.line ?? "#e5e8ee"),
    muted: vars.muted ?? "#5a6472",
    stripBg: page(o.stripBg, palette.accent),
    stripInk: page(o.stripInk, "#ffffff"),
    headerBg: page(o.headerBg, bg),
    headerInk: page(o.headerInk, palette.ink),
    footerBg: page(o.footerBg, bg),
    footerInk: page(o.footerInk, vars.muted ?? "#5a6472"),
    btnBg: page(o.btnBg, palette.accent),
    btnInk: page(o.btnInk, "#ffffff"),
    priceNow: page(o.priceNow, palette.ink),
    priceWas: page(o.priceWas, vars.muted ?? "#5a6472"),
    offBg: page(o.offBg, palette.badge),
    offInk: page(o.offInk, "#ffffff"),
    ratingInk: page(o.ratingInk, vars.muted ?? "#5a6472"),
    cardBg: page(o.cardBg, vars.panel ?? "#ffffff"),
    cardBorder: page(o.cardBorder, vars.line ?? "#e5e8ee"),
    inputBg: page(o.inputBg, "#ffffff"),
    inputInk: page(o.inputInk, palette.ink),
    inputBorder: page(o.inputBorder, vars.line ?? "#e5e8ee"),
    trustInk: page(o.trustInk, vars.muted ?? "#5a6472"),
    faqInk: page(o.faqInk, palette.ink),
    link: page(o.linkColor, palette.accent),
    h1: page(o.h1Color, palette.ink),
    sub: page(o.subColor, vars.muted ?? "#5a6472"),
    price: page(o.priceColor, palette.ink),
    badgeInk: page(o.badgeColor2, "#ffffff"),
    btnInkText: page(o.btnColor, "#ffffff"),
    trust: page(o.trustColor, vars.muted ?? "#5a6472"),
    cardText: page(o.cardTextColor, vars.muted ?? "#5a6472"),
    question: page(o.questionColor, palette.ink),
    footerText: page(o.footerColor, vars.muted ?? "#5a6472"),
    formLabel: page(o.formLabelColor, vars.muted ?? "#5a6472"),
  };
}

export type AuditInput = {
  colours: Record<string, string>;
  numbers: Record<string, number | string | undefined>;
  /** Which sections the page actually draws: a pair in a section that is off is not checked. */
  sections: { order: boolean; faq: boolean; rating: boolean };
};

/** Everything the page sets in type, against the surface it sits on. */
export function audit({ colours, numbers, sections }: AuditInput): ContrastReport {
  const size = (s: string, w: string): TextSize => textSize(Number(numbers[s] ?? 16), Number(numbers[w] ?? 400));
  const pairs: TextPair[] = [
    { name: "نص الصفحة على الخلفية", ink: colours.ink ?? null, bg: colours.bg ?? null, size: "normal", inkField: "inkColor", bgField: "bgColor" },
    { name: "العنوان على الخلفية", ink: colours.h1 ?? null, bg: colours.bg ?? null, size: size("h1Size", "h1Weight"), inkField: "h1Color", bgField: "bgColor" },
    { name: "السطر تحت العنوان", ink: colours.sub ?? null, bg: colours.bg ?? null, size: size("subSize", "subWeight"), inkField: "subColor", bgField: "bgColor" },
    { name: "السعر على الخلفية", ink: colours.price ?? null, bg: colours.bg ?? null, size: size("priceSize", "priceWeight"), inkField: "priceColor", bgField: "bgColor" },
    { name: "نص الزرار على الزرار", ink: colours.btnInkText ?? null, bg: colours.btnBg ?? null, size: size("btnSize", "btnWeight"), inkField: "btnColor", bgField: "btnBg" },
    { name: "نص الخصم على شارة الخصم", ink: colours.badgeInk ?? null, bg: colours.offBg ?? null, size: size("badgeSize", "badgeWeight"), inkField: "badgeColor2", bgField: "offBg" },
    { name: "نص الكروت على الكرت", ink: colours.cardText ?? null, bg: colours.cardBg ?? null, size: size("cardTextSize", "cardTextWeight"), inkField: "cardTextColor", bgField: "cardBg" },
    { name: "السؤال على الكرت", ink: colours.question ?? null, bg: colours.cardBg ?? null, size: size("questionSize", "questionWeight"), inkField: "questionColor", bgField: "cardBg" },
    { name: "الفوتر على خلفية الفوتر", ink: colours.footerText ?? null, bg: colours.footerBg ?? null, size: size("footerSize", "footerWeight"), inkField: "footerColor", bgField: "footerBg" },
    { name: "سطر الثقة على الخلفية", ink: colours.trust ?? null, bg: colours.bg ?? null, size: size("trustSize", "trustWeight"), inkField: "trustColor", bgField: "bgColor" },
    { name: "نص الإدخال جوه الفورم", ink: colours.inputInk ?? null, bg: colours.inputBg ?? null, size: "normal", inkField: "inputInk", bgField: "inputBg" },
    { name: "هيدر الصفحة", ink: colours.headerInk ?? null, bg: colours.headerBg ?? null, size: "normal", inkField: "headerInk", bgField: "headerBg" },
    { name: "الشريط العلوي", ink: colours.stripInk ?? null, bg: colours.stripBg ?? null, size: "normal", inkField: "stripInk", bgField: "stripBg" },
    { name: "اللينكات على الخلفية", ink: colours.link ?? null, bg: colours.bg ?? null, size: "normal", inkField: "linkColor", bgField: "bgColor" },
  ];
  if (sections.order) pairs.push({ name: "لابل الفورم على اللوحة", ink: colours.formLabel ?? null, bg: colours.panel ?? null, size: size("formLabelSize", "formLabelWeight"), inkField: "formLabelColor", bgField: "panelColor" });
  if (sections.faq) pairs.push({ name: "نص الأسئلة على اللوحة", ink: colours.faqInk ?? null, bg: colours.panel ?? null, size: "normal", inkField: "faqInk", bgField: "panelColor" });
  if (sections.rating) pairs.push({ name: "التقييم على الخلفية", ink: colours.ratingInk ?? null, bg: colours.bg ?? null, size: "normal", inkField: "ratingInk", bgField: "bgColor" });

  const text = checkText(pairs);
  const edges: EdgePair[] = [
    { name: "حدود الكروت", ink: colours.cardBorder ?? null, bg: colours.bg ?? null, inkField: "cardBorder", bgField: "bgColor" },
    { name: "حدود الإدخال", ink: colours.inputBorder ?? null, bg: colours.inputBg ?? null, inkField: "inputBorder", bgField: "inputBg" },
  ];
  return { blocking: text.blocking, warnings: [...text.warnings, ...checkEdges(edges)], checked: text.checked };
}

/**
 * One audit for both sides of the same rule: the studio runs it on every change so the merchant sees
 * the failing pair while she is still picking, and the publish route runs it on the final options.
 * Same function, so the warning she saw and the gate that stops her cannot disagree.
 */
export function auditFor(
  values: Record<string, unknown>,
  sections?: { order: boolean; faq: boolean; rating: boolean },
): ContrastReport {
  const text = (key: string): string => (typeof values[key] === "string" ? (values[key] as string) : "");
  const num = (key: string): number | undefined => {
    const v = values[key];
    if (typeof v === "number") return v;
    if (typeof v === "string" && v.trim() !== "") return Number(v);
    return undefined;
  };
  const palette = PALETTES.find((p) => p.key === text("palette")) ?? PALETTES[0]!;
  const skin = THEME_CSS[text("theme")] ?? THEME_CSS.a!;
  const order = Array.isArray(values.order) ? (values.order as unknown[]).map(String) : null;
  return audit({
    colours: resolveColours(
      values as unknown as Record<string, string | undefined>,
      {
        bg: text("bgColor") || palette.bg,
        accent: text("accentColor") || palette.accent,
        ink: text("inkColor") || palette.ink,
        badge: text("badgeColor") || palette.badge,
      },
      skin.vars,
    ),
    numbers: {
      h1Size: num("h1Size"), h1Weight: num("h1Weight"), subSize: num("subSize"), subWeight: num("subWeight"),
      priceSize: num("priceSize"), priceWeight: num("priceWeight"), btnSize: num("btnSize"), btnWeight: num("btnWeight"),
      badgeSize: num("badgeSize"), badgeWeight: num("badgeWeight"), cardTextSize: num("cardTextSize"), cardTextWeight: num("cardTextWeight"),
      questionSize: num("questionSize"), questionWeight: num("questionWeight"), footerSize: num("footerSize"), footerWeight: num("footerWeight"),
      trustSize: num("trustSize"), trustWeight: num("trustWeight"), formLabelSize: num("formLabelSize"), formLabelWeight: num("formLabelWeight"),
    },
    sections: sections ?? {
      order: order ? order.includes("order") : true,
      faq: order ? order.includes("faq") : true,
      rating: values.showRating !== false,
    },
  });
}
