import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Text contrast guard. The tokens are the single source of colour, so the check runs
 * against them: every text/background pair below must clear 4.5:1 (WCAG AA for normal
 * text). A token change that breaks readability fails here instead of shipping.
 */

const css = readFileSync("app/globals.css", "utf8");

function block(name: string): string {
  const start = css.indexOf(name);
  return css.slice(start, css.indexOf("}", start));
}

const rootBlock = block(":root {");
const darkBlock = block(".dark {");

function parse(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of src.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    const key = m[1];
    const value = m[2];
    if (key && value) out[key] = value.trim();
  }
  return out;
}

function resolve(name: string, vals: Record<string, string>, depth = 0): string | null {
  const v = vals[name];
  if (!v) return null;
  const ref = v.match(/^var\(--([a-z0-9-]+)\)$/);
  const refName = ref?.[1];
  if (refName && depth < 5) return resolve(refName, vals, depth + 1);
  return v;
}

function toRgb(expr: string): [number, number, number] {
  const m = expr.match(/oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)/);
  if (!m) return [0, 0, 0];
  const [L, C, hDeg] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const h = (hDeg * Math.PI) / 180;
  const a = C * Math.cos(h);
  const b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const mm = m_ ** 3;
  const s = s_ ** 3;
  const enc = (x: number) => {
    const c = Math.max(0, Math.min(1, x));
    return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  };
  return [
    enc(4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s),
    enc(-1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s),
    enc(-0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s),
  ];
}

function luminance([r, g, b]: [number, number, number]): number {
  const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(fg: string, bg: string, vals: Record<string, string>): number {
  const a = luminance(toRgb(resolve(fg, vals) ?? ""));
  const b = luminance(toRgb(resolve(bg, vals) ?? ""));
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS: Array<[string, string]> = [
  ["foreground", "background"],
  ["foreground", "card"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["primary", "card"],
  ["primary", "background"],
  ["primary-foreground", "primary"],
  ["success", "card"],
  ["destructive", "card"],
  ["warning", "card"],
];

describe("token contrast", () => {
  for (const theme of ["light", "dark"] as const) {
    const vals = theme === "light" ? parse(rootBlock) : { ...parse(rootBlock), ...parse(darkBlock) };
    for (const [fg, bg] of PAIRS) {
      it(`${theme}: ${fg} on ${bg} clears 4.5:1`, () => {
        const ratio = contrast(fg, bg, vals);
        expect(ratio).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
});
