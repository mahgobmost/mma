// The two controls that decide what a shop looks like before any other colour matters: the brand colour
// and the typeface. Everything else in the customiser is a shade of these two.
//
// The editor renders all 318 fields of theme-schema.json, and neither of these was there by a name a
// merchant would recognise: the accent was filed as «لون أزرار الشراء» inside a collapsed group of
// thirteen card colours, and the shop's typeface was not a field at all — only eleven separate per-level
// font families. The first group opens on four page colours, so the screen read as four fields, and the
// one colour that paints the header, the banner and every buy button could not be changed from it.
//
// The keys here are the legacy ones every reader already understands: `accent` and `accentInk` (the ink
// that sits on it), `font` and `fontDisplay` (body and titles). `identityOverrides` is the only place that
// decides which keys one control writes, so the screen and the resolver cannot drift apart again.

export type IdentityKey = "accent" | "font";

export const IDENTITY_FIELDS: Array<{ key: IdentityKey; label: string; kind: "colour" | "family"; hint: string }> = [
  { key: "accent", label: "لون البراند", kind: "colour", hint: "بيصبغ الزراير واللينكات والهيدر وشريط الإعلان" },
  { key: "font", label: "خط المتجر", kind: "family", hint: "بيمشي على النص والعناوين — العنوان بياخد نفس الخط" },
];

/**
 * The families the app actually loads. A family typed here that nobody downloaded renders as the
 * browser's default, and the merchant reads that as «الخط مش بيتغير» — so the control offers these
 * and nothing else. `lib/store/identity.test.ts` fails if this list and the schema's family options
 * ever name different faces.
 */
export const FONT_FAMILIES: Array<{ label: string; value: string }> = [
  { label: "IBM Plex Sans Arabic", value: "\"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif" },
  { label: "Bricolage Grotesque", value: "\"Bricolage Grotesque\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif" },
  { label: "Alexandria", value: "\"Alexandria\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif" },
  { label: "Inter", value: "\"Inter\", \"IBM Plex Sans Arabic\", system-ui, -apple-system, sans-serif" },
  { label: "Playfair Display", value: "\"Playfair Display\", \"Alexandria\", serif" },
];

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function luminance(hex: string): number | null {
  const match = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(String(hex ?? "").trim());
  if (!match) return null;
  const raw = match[1]!.length === 3 ? match[1]!.split("").map((digit) => digit + digit).join("") : match[1]!;
  return 0.2126 * channel(parseInt(raw.slice(0, 2), 16)) + 0.7152 * channel(parseInt(raw.slice(2, 4), 16)) + 0.0722 * channel(parseInt(raw.slice(4, 6), 16));
}

/**
 * The ink that stays readable on this colour. A merchant picking a yellow brand colour would otherwise
 * get the preset's white button text on it — a buy button nobody can read, and no field on the screen
 * that says so.
 */
export function readableInk(hex: string): string {
  const lum = luminance(hex);
  if (lum === null) return "#ffffff";
  const onWhite = 1.05 / (lum + 0.05);
  const onBlack = (lum + 0.05) / 0.05;
  return onBlack >= onWhite ? "#101010" : "#ffffff";
}

/** The override keys one identity control writes. Both of each pair, or the shop keeps half the change. */
export function identityOverrides(key: IdentityKey, value: string): Record<string, string> {
  const clean = String(value ?? "").trim();
  if (key === "accent") return { accent: clean, accentInk: readableInk(clean) };
  return { font: clean, fontDisplay: clean };
}
