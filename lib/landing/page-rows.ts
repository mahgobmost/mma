// One row shape for the pages table, used by anything that lists them.
//
// The slug lives in a column (0133) and in the body; a database without 0133 has no column, so the
// read that asks for it can fail and the fallback read returns rows without it. Both land here, which
// is why `slug` is optional and the body is read through a helper instead of a nested type.
export type PageRow = {
  id: string;
  workspace_id: string;
  created_at: string | null;
  slug?: string | null;
  body: unknown;
};

/** The page's address: the column first, the copy inside the body after it. */
export function pageSlug(row: PageRow): string {
  const body = (row.body ?? {}) as { slug?: string };
  return String(row.slug ?? body.slug ?? "").trim();
}

/** The page's own finished HTML. Empty means a draft that was never published. */
export function pageHtml(row: PageRow): string {
  const body = (row.body ?? {}) as { html?: string };
  return String(body.html ?? "").trim();
}
