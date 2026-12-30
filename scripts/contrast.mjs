// Reads the token block out of app/globals.css and prints the WCAG ratio of every pair the
// product actually renders. No pair is assumed: each line names the foreground, the background
// and the smallest type size it is used at, because AA asks for 4.5:1 under 24px and 3:1 above.
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const start = css.indexOf(":root {", css.indexOf("Design system v2"));
const darkAt = css.indexOf(".dark {", start);
const block = css.slice(start, darkAt);
const dark = css.slice(darkAt);

const parse = (text) => {
  const out = {};
  for (const m of text.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
};
const light = parse(block);
const darkMap = { ...light, ...parse(dark) };

const resolve = (map, value, depth = 0) => {
  if (depth > 6) return value;
  const v = String(value).trim();
  const ref = v.match(/^var\(--([a-z0-9-]+)\)$/);
  if (ref) return resolve(map, map[ref[1]] ?? v, depth + 1);
  return v;
};
// A soft tint in the dark theme is written as #rrggbbaa over the card, so the colour a reader sees is
// the composite, not the raw hex. Measuring the raw value would fail a pair that actually passes.
const over = (fg, bg) => {
  const parse = (h) => {
    const n = parseInt(h.slice(1), 16);
    const a = h.length === 9 ? ((n & 255) / 255) : 1;
    return [((n >> 24) & 255), ((n >> 16) & 255), ((n >> 8) & 255), a];
  };
  if (fg.length !== 9) return fg;
  const [r1, g1, b1, a] = parse(fg);
  const [r2, g2, b2] = parse(bg);
  const mix = (x, y) => Math.round(x * a + y * (1 - a));
  return "#" + [mix(r1, r2), mix(g1, g2), mix(b1, b2)].map((c) => c.toString(16).padStart(2, "0")).join("");
};

const hex = (value) => {
  const v = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(v)) return v;
  if (/^#[0-9a-f]{8}$/i.test(v)) return v.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(v)) return "#" + v.slice(1).split("").map((c) => c + c).join("");
  return null;
};
const lum = (h) => {
  const n = parseInt(h.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const pairs = [
  ["text-primary", "surface-page", "body 14–16"],
  ["text-primary", "surface-card", "body 14–16"],
  ["text-primary", "surface-sunken", "body 14–16"],
  ["text-secondary", "surface-card", "body 14–16"],
  ["text-secondary", "surface-page", "body 14–16"],
  ["text-muted", "surface-card", "hint 12–13"],
  ["text-muted", "surface-page", "hint 12–13"],
  ["text-disabled", "surface-card", "disabled 13"],
  ["text-on-accent", "accent-solid", "button 15"],
  ["text-on-accent", "accent-solid-hover", "button 15 hover"],
  ["accent-text", "surface-card", "link 14"],
  ["accent-text", "surface-page", "link 14"],
  ["accent-text", "surface-sunken", "link 14"],
  ["badge-text", "success-soft", "badge 12"],
  ["badge-text", "warning-soft", "badge 12"],
  ["badge-text", "error-soft", "badge 12"],
  ["badge-text", "info-soft", "badge 12"],
  ["success", "surface-card", "dot 10", 3],
  ["danger-graphic", "surface-card", "dot 10 dark-only", 3],
  ["text-inverse", "surface-inverse", "inverse 14"],
  ["sidebar-text", "sidebar-bg", "nav 14"],
  ["sidebar-text-active", "sidebar-bg", "nav active 14"],
];

const rows = [];
for (const [fgKey, bgKey, use, min] of pairs) {
  for (const mode of ["light", "dark"]) {
    const map = mode === "light" ? light : darkMap;
    const card = hex(resolve(map, map["surface-card"] ?? "")) ?? "#ffffff";
    const fg = hex(resolve(map, map[fgKey] ?? ""));
    const bgRaw = hex(resolve(map, map[bgKey] ?? ""));
    const bg = bgRaw ? over(bgRaw, card) : null;
    if (!fg || !bg) {
      rows.push({ mode, pair: `${fgKey} / ${bgKey}`, ratio: "?", verdict: "unresolved", use });
      continue;
    }
    const r = ratio(over(fg, bg), bg);
    const big = /44|36|30|24/.test(use) && !/12|13|14|15/.test(use);
    const need = min ?? (big ? 3 : 4.5);
    rows.push({ mode, pair: `${fgKey} / ${bgKey}`, ratio: r.toFixed(2), verdict: r >= need ? "AA" : `FAIL (needs ${need})`, use, fg, bg });
  }
}

const fail = rows.filter((r) => r.verdict !== "AA");
console.log("mode  pair                              ratio  verdict   use");
for (const r of rows) console.log(`${r.mode.padEnd(5)} ${r.pair.padEnd(33)} ${String(r.ratio).padStart(5)}  ${r.verdict.padEnd(9)} ${r.use}`);
console.log(`\n${rows.length} pairs · ${rows.length - fail.length} pass · ${fail.length} fail`);
if (fail.length) {
  console.log("\nFAILING:");
  for (const r of fail) console.log(`  ${r.mode} ${r.pair} = ${r.ratio} (${r.fg} on ${r.bg}) — ${r.use}`);
}
