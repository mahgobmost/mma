// Arabic spelling, written several ways, read as one.
//
// This lives on its own because both the library and the corpus need it, and when each imported it
// from the other the two modules formed a cycle: the corpus was evaluated while the library's lists
// were still undefined, and reading them threw before a single test ran.

/** Strip the diacritics and unify the letters Arabic writes more than one way. */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
