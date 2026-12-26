// Naming a section, and naming a copy of one. Nothing here renders, imports a renderer, or reads a
// setting: `hero#2` is a string rule, and the editor's rails need it in the browser without dragging
// the page builder in with it. The renderer re-exports these, so there is one rule and one file.
import { SECTION_META_KEYS } from "./section-meta";

export type SectionKey = (typeof SECTION_META_KEYS)[number];

/** The section a key names: `hero#2` is a copy of `hero`, and `hero` is itself. */
export function baseSection(key: string): SectionKey {
  return String(key).split("#")[0] as SectionKey;
}

/** The id a copy of a section gets: the first free `hero#2`, `hero#3`, … */
export function nextCopyId(key: string, order: string[] | undefined): string {
  const base = baseSection(key);
  const taken = new Set((order ?? []).map(String));
  for (let n = 2; n < 1000; n += 1) {
    const id = `${base}#${n}`;
    if (!taken.has(id)) return id;
  }
  return `${base}#1000`;
}

/** Whether a key names a copy rather than a section of the page. */
export function isCopyKey(key: string): boolean {
  return String(key).includes("#");
}
