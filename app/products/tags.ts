// The tag rules, without the screen: one typed string in, the list out, and the sentence when it will
// not go in. Kept apart from the component so the rules are tested without a browser and a database.

/** The longest tag the field takes. A tag is a label on a shelf, not a sentence. */
export const TAG_MAX_LENGTH = 24;
/** How many tags one product may carry. Past this the filter stops being a filter. */
export const TAGS_MAX = 12;

/**
 * One typed tag, cleaned: no leading «#», no run of spaces, no leading or trailing space.
 * Null when there is nothing left to store — an empty field is not a tag called "".
 */
export function normalizeTag(raw: string): string | null {
  const cleaned = raw.replace(/#/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, TAG_MAX_LENGTH).trim();
}

/** The same tag in two spellings is one tag: the comparison ignores case, the stored one keeps its own. */
export function sameTag(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * Adds a typed tag to a list, and says why when it will not add one. The list returned is a new array:
 * the caller writes it, and a rejected add returns the list it was given.
 */
export function addTag(tags: string[], raw: string): { tags: string[]; error: string | null } {
  const next = normalizeTag(raw);
  if (!next) return { tags, error: "اكتبي الوسم الأول." };
  // The sentence names the spelling that is already stored, not the one just typed: the merchant has to
  // recognise the tag she is being told about.
  const already = tags.find((tag) => sameTag(tag, next));
  if (already) return { tags, error: `«${already}» موجود على المنتج بالفعل.` };
  if (tags.length >= TAGS_MAX) return { tags, error: `المنتج بياخد ${TAGS_MAX} وسم بحد أقصى — شيل واحد الأول.` };
  return { tags: [...tags, next], error: null };
}

/** Removes one tag, matching the way `addTag` matched it. */
export function removeTag(tags: string[], tag: string): string[] {
  return tags.filter((entry) => !sameTag(entry, tag));
}
