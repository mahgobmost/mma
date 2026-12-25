// What a field is called in Arabic.
//
// The catalogue already names every field for the owner in the brain form; the generated-fields
// page printed the raw key instead, so `audience.emotional_drivers` was what he saw. This looks
// the label up from the same catalogue, so there is one naming and no second list to drift.
import { BRAND_BRAIN_SECTIONS } from "./catalog";

const LABELS = new Map<string, string>();
const SECTION_LABELS = new Map<string, string>();
for (const section of BRAND_BRAIN_SECTIONS) {
  SECTION_LABELS.set(section.key, section.label);
  for (const field of section.fields) LABELS.set(`${section.key}.${field.key}`, field.label);
}

/** The Arabic name of `section.field`, or the key itself when the catalogue has no entry. */
export function fieldLabel(key: string): string {
  return LABELS.get(key) ?? key;
}

export function sectionLabel(key: string): string {
  return SECTION_LABELS.get(key) ?? key;
}

/** True when the catalogue names this field, so a caller can tell a known name from a raw key. */
export function hasLabel(key: string): boolean {
  return LABELS.has(key);
}
