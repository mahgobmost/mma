// What a row in «الصفحات» can actually do, decided in one place.
//
// The screen drew «أعد نشرها» on every row that was not current, and a store row is never current: a store
// has no stored HTML to compare, so the marker check fails on it and the button appeared. Pressing it asked
// the republish route to rebuild stored HTML a shop does not have, and the merchant got «مسودة ماتنشرتش بعد»
// under a green «متجر شغال» — a shop that is serving customers, described as an unpublished draft, with a
// button that can only fail.
//
// The two kinds of row are served by two different routes and neither can be judged by the other's rule:
//   a landing page is stored HTML — no html is a draft that can be published, and html with an older form
//   can be rebuilt;
//   a store is built from its row on every request — its slug is the publish (`hasStoreSlug` in
//   `lib/store/published.ts`), so there is nothing to publish and nothing to republish.
export type PageRow = {
  id: string;
  /** A row carries more than this (`facts`, `theme`, `options`…); only these three decide the buttons. */
  body?: { html?: string; slug?: string; slots?: unknown; [key: string]: unknown } | null;
  /** The page's own slug column (0133), absent until that migration is applied. */
  slug?: string | null;
};

export type RowKind = "store" | "landing";

export type RowActions = {
  kind: RowKind;
  /** Live for a visitor right now, by the rule of its own kind. */
  live: boolean;
  /** The button that makes a landing draft serve. Never drawn for a store. */
  publish: boolean;
  /** Rebuilding a landing page that was published once with an older form. Never drawn for a store. */
  republish: boolean;
  /** Where «افتح المتجر» goes, for a store that has an address. */
  storeHref: string | null;
  /** Where «افتح الصفحة» goes, for a landing page that has HTML. */
  pageHref: string | null;
};

/**
 * A row that is a store, not a landing page: a slug, no slots, and no stored HTML.
 *
 * Stored HTML is what makes a row a landing page, whatever else the row carries — a page published before
 * slots were kept would otherwise be read as a store and offered its `/s/` address, which does not serve it.
 */
export function isStoreRow(row: PageRow): boolean {
  const slug = String(row.body?.slug ?? "").trim();
  return slug !== "" && !row.body?.slots && !String(row.body?.html ?? "");
}

export function rowActions(row: PageRow, options: { currentForm: boolean }): RowActions {
  const html = row.body?.html ?? "";
  const slug = String(row.body?.slug ?? "").trim();
  if (isStoreRow(row)) {
    // `live` is the same answer the storefront gives: a store with a slug answers at its own address.
    return { kind: "store", live: Boolean(slug), publish: false, republish: false, storeHref: slug ? `/s/${slug}` : null, pageHref: null };
  }
  const draft = html === "";
  return {
    kind: "landing",
    live: !draft,
    publish: draft,
    republish: !draft && !options.currentForm,
    storeHref: null,
    pageHref: draft ? null : `/l/${row.slug || row.body?.slug || row.id}`,
  };
}
