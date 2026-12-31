// One answer to «is this store serving?», and nothing else.
//
// This file imports nothing on purpose. `lib/store/page.ts` reaches `publicReader()` — the service key — and a
// client screen may never pull that in; the onboarding and dashboard pages are client files, and they need this
// rule. Keeping the rule in a leaf module is what lets the storefront and the «جهّز متجرك» step share it.

/**
 * A store is live when it has a slug, and that is a different rule from a landing page's.
 *
 * A landing page is stored HTML: the publish path writes `body.html` and the visitor is served that string, so
 * a row without html has nothing to serve and is a draft. A store is not stored HTML — `/s/<slug>` builds the
 * page from the products, the theme and the options on every request, so its row is the page. Asking a store
 * for `html` measured it with the landing page's ruler: a shop with a slug, products and a theme was called a
 * draft, its own address answered 404, and «انشر» refused it for having no slots.
 */
export function hasStoreSlug(body: unknown): boolean {
  return String((body as { slug?: string } | undefined)?.slug ?? "").trim() !== "";
}

/** The store, or null when it is not serving. Used by every page under `/s/[slug]`. */
export function liveStore<T extends { published: boolean }>(store: T | null): T | null {
  return store && store.published ? store : null;
}
