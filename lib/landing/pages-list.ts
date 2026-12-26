// The pages the studio can open, and the two things the top bar needs from each: a name a merchant
// reads and the currency that page prints.
//
// The rule this file keeps: the picker must never show a merchant an id. An id is a database fact,
// not a page name; a select that reads `d14b6f96-738b-…` tells her nothing about what she is editing.
// So a page is named by what the page itself calls the product (`facts.name`), then by its headline,
// and only when both are empty by a plain fallback name.
//
// The currency is read from the same place the renderer reads it (`facts.currency`), so the list and
// the page cannot print two different currencies for one product. When the page states none, the
// caller falls back to the product row's own currency — this file returns null rather than guessing.
//
// It imports nothing, so the route, the panel and the guards can all read it.

export type PageRow = {
  id: string;
  headline?: string | null;
  body?: unknown;
};

export type PageOption = {
  id: string;
  name: string;
  currency: string | null;
};

/** The name a page goes by, in the merchant's own words. */
export const UNNAMED_PAGE = "الصفحة الرئيسية";

function factsOf(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== "object") return {};
  const facts = (body as { facts?: unknown }).facts;
  return facts && typeof facts === "object" ? (facts as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** The currency the page prints, or null when the page states none. */
export function pageCurrency(body: unknown): string | null {
  const currency = text(factsOf(body).currency);
  return currency || null;
}

/** The page's own name: the product's name, else its headline, else the fallback. */
export function pageName(row: PageRow): string {
  const name = text(factsOf(row.body).name) || text(row.headline);
  if (!name) return UNNAMED_PAGE;
  // A headline can be a whole sentence; the picker is one line of a top bar.
  return name.length > 48 ? `${name.slice(0, 47).trimEnd()}…` : name;
}

/**
 * The picker's options, newest first as the query returns them, with the page being edited always
 * present: a select whose value is not among its options renders blank, and a blank page picker is
 * exactly the "what am I editing?" the name is there to answer.
 */
export function pageOptions(rows: PageRow[] | null | undefined, currentId?: string | null): PageOption[] {
  const seen = new Set<string>();
  const options: PageOption[] = [];
  for (const row of rows ?? []) {
    const id = text(row?.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    options.push({ id, name: `${pageName(row)} · ${id.slice(0, 4)}`, currency: pageCurrency(row?.body) });
  }
  const current = text(currentId);
  if (current && !seen.has(current)) {
    options.unshift({ id: current, name: UNNAMED_PAGE, currency: null });
  }
  return options;
}
