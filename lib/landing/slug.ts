// A readable link for a published page: /l/sa3a-t-ultra instead of /l/9f3c2b1a-…
//
// A merchant shares this link on WhatsApp and reads it out on the phone. That is why the slug is
// Latin letters even for an Arabic product name: an Arabic path is percent-encoded the moment it
// leaves the browser, and «%D8%B3%D8%A7%D8%B9%D8%A9» is not something anyone reads out loud.
//
// The slug is stored on the page itself (`body.slug`) so it survives a redeploy and can be edited
// later. It is only a second way to reach the page: the id keeps working exactly as it did.

const LETTERS: Record<string, string> = {
  "ا": "a", "أ": "a", "إ": "i", "آ": "a", "ب": "b", "ت": "t", "ث": "th", "ج": "g", "ح": "h",
  "خ": "kh", "د": "d", "ذ": "z", "ر": "r", "ز": "z", "س": "s", "ش": "sh", "ص": "s", "ض": "d",
  "ط": "t", "ظ": "z", "ع": "3", "غ": "gh", "ف": "f", "ق": "k", "ك": "k", "ل": "l", "م": "m",
  "ن": "n", "ه": "h", "و": "o", "ي": "i", "ى": "a", "ة": "a", "ء": "", "ئ": "e", "ؤ": "o",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

/** The Latin letters a reader can type for an Arabic word. */
export function transliterate(text: string): string {
  let out = "";
  for (const char of text.normalize("NFKD")) {
    const mapped = LETTERS[char];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    // Accents that NFKD split off, and anything that is not a letter or a digit, becomes a break.
    if (/[\u0300-\u036f]/.test(char)) continue;
    out += char;
  }
  return out;
}

/**
 * A slug from what the page is about. Empty when the name has nothing to say in Latin letters, so
 * the caller falls back to the id instead of publishing a link that reads like «—».
 */
export function slugify(text: string): string {
  const latin = transliterate(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
  // Cut at a word, not mid-word: «sa3a-t-ultra-bshia» reads better than «sa3a-t-ultra-bsh».
  if (latin.length <= 40) return latin;
  const cut = latin.slice(0, 40);
  const lastDash = cut.lastIndexOf("-");
  return (lastDash > 12 ? cut.slice(0, lastDash) : cut).replace(/-+$/g, "");
}

/** The slug a page gets when nobody typed one: its name, and the id's first block when that is empty. */
export function slugFor(name: string, id: string): string {
  const fromName = slugify(name);
  if (fromName.length >= 3) return fromName;
  return `page-${id.replace(/-/g, "").slice(0, 8)}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isPageId(value: string): boolean {
  return UUID.test(value);
}

/** Slugs that would collide with the app's own routes, or that nobody should be able to claim. */
const RESERVED = new Set([
  "api", "studio", "login", "signup", "dashboard", "pages", "orders", "l", "admin", "run", "runs",
  "brand", "copy", "builder", "assets", "settings", "team", "security",
]);

/**
 * The slug to try after a collision: the base itself, then the base with a short tail. A merchant who
 * publishes a shop called «نور» should get `nour`, not `nour-9f3c`, and the tail is only there so a
 * second shop with the same name can still publish.
 */
export function slugRetry(base: string, attempt: number, salt: string): string {
  if (attempt <= 0) return base;
  const tail = salt.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4) || String(attempt);
  return `${base}-${tail}`;
}

export type SlugProblem = { ok: false; message: string } | { ok: true; slug: string };

/** What a person typed, checked before it is stored: readable, not a route, and unique. */

// The address is unique **everywhere**, not per shop: `/l/<slug>` carries no workspace, so two shops on
// the same word send one shop's customers to the other's page. The check that decides «free» has to be
// the same scope as the unique index, or the index refuses a write the check said was fine.
export function checkSlug(input: string): SlugProblem {
  const slug = slugify(input);
  if (!slug) return { ok: false, message: "اللينك لازم يكون فيه حروف أو أرقام." };
  if (slug.length < 3) return { ok: false, message: "اللينك قصير أوي — ٣ حروف على الأقل." };
  if (RESERVED.has(slug)) return { ok: false, message: `«${slug}» محجوز للتطبيق نفسه — اختاري غيره.` };
  return { ok: true, slug };
}
