// Building the shop's own navigation.
//
// The menu has always been in the data (`options.menu`, read by `readMenu`) and the storefront has always
// drawn it — but nothing ever wrote it: a merchant could not add «العروض» or a link to her WhatsApp, and
// the header fell back to the catalogue links for ever. Data with no screen is the same dead end as a
// screen with no data.
//
// The rules are Shopify's menu editor in miniature: an ordered list, a label the merchant writes, a link
// she picks, a cap, and no empty row saved.
export type MenuLink = { label: string; href: string };

export const MENU_LIMIT = 12;

/** What a stored list says, cleaned. A broken entry is dropped, never saved as a half row. */
export function parseMenu(raw: unknown): MenuLink[] {
  if (!Array.isArray(raw)) return [];
  const links: MenuLink[] = [];
  for (const entry of raw.slice(0, MENU_LIMIT)) {
    if (!entry || typeof entry !== "object") continue;
    const label = String((entry as { label?: unknown }).label ?? "").trim();
    const href = String((entry as { href?: unknown }).href ?? "").trim();
    if (!label || !href) continue;
    links.push({ label, href });
  }
  return links;
}

/** One step up or down. The ends are a no-op, not an error: a merchant pressing «فوق» on the first row
 *  has not made a mistake. */
export function moveMenu(links: MenuLink[], index: number, direction: -1 | 1): MenuLink[] {
  const target = index + direction;
  if (index < 0 || index >= links.length || target < 0 || target >= links.length) return links;
  const next = [...links];
  const [row] = next.splice(index, 1);
  if (!row) return links;
  next.splice(target, 0, row);
  return next;
}

export function addMenu(links: MenuLink[], link: MenuLink): MenuLink[] {
  const label = link.label.trim();
  const href = link.href.trim();
  if (!label || !href) return links;
  if (links.length >= MENU_LIMIT) return links;
  // The same page twice is a menu that looks broken, not a menu with two entries.
  if (links.some((row) => row.href === href)) return links;
  return [...links, { label, href }];
}

export function removeMenu(links: MenuLink[], index: number): MenuLink[] {
  if (index < 0 || index >= links.length) return links;
  return links.filter((_, at) => at !== index);
}

/** The label a page gets when it is added: the merchant's own page title, else the page's key. */
export function labelForPage(title: string | null | undefined, fallback: string): string {
  const clean = (title ?? "").trim();
  return clean || fallback;
}

/** The links a shop can offer besides its products: its own pages, and the two the store always has. */
export function pageChoices(slug: string, pages: Array<{ key: string; title: string | null }>): Array<{ label: string; href: string }> {
  const base = `/s/${encodeURIComponent(slug)}`;
  return [
    { label: "المتجر", href: base },
    ...pages
      .filter((page) => page.key.trim())
      .map((page) => ({ label: labelForPage(page.title, page.key), href: `${base}/pages/${encodeURIComponent(page.key)}` })),
    { label: "تتبّع الأوردر", href: `${base}/track` },
  ];
}
