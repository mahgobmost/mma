// The store's own look: one place for the sizes, the spacing and the colours every store page uses.
//
// The reference is an editorial storefront — big type, wide margins, thin rules, a quiet palette with
// one accent — rebuilt from its arrangement and proportions, not from its files. Everything here is a
// token so a theme is a different set of values, not a different page.
export const PRESTIGE = {
  ink: "#111111",
  muted: "#6b6b6b",
  line: "#e5e2dd",
  paper: "#fbfaf8",
  card: "#ffffff",
  accent: "#1f3b2c",
  radius: 2,
  gutter: 20,
  maxWidth: 1180,
  font: '"Noto Kufi Arabic", "Segoe UI", Tahoma, system-ui, sans-serif',
  // Type that carries the page: a large, tight heading and a small, wide label above it.
  h1: { size: 40, line: 1.25, weight: 700, letter: "-0.5px" },
  h2: { size: 26, line: 1.35, weight: 700, letter: "0" },
  label: { size: 11, line: 1.4, weight: 700, letter: "2px" },
  body: { size: 15, line: 1.9, weight: 400, letter: "0" },
} as const;

/** A section's vertical rhythm: generous on a desktop, tighter on a phone. */
export function sectionPad(compact = false): string {
  return compact ? "28px 0" : "clamp(32px, 6vw, 72px) 0";
}
