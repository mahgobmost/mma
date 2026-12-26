// The store's products, and the one job the landing page has with them: turn the id a merchant picked
// into the three lines the upsell block already prints.
//
// The rules this file keeps, in the order they bite:
//   * nothing here invents a number. A product whose page states no price prints no price at all;
//   * a product the shop no longer sells, or an id that is not in the catalogue any more, hides the
//     block instead of selling at a price nobody will honour;
//   * an empty pick is not a failure: it means the merchant typed the three lines herself, and that
//     path stays exactly as it was.
//
// It imports nothing, so the renderer, the preview route, the publish route and the guards can all
// read it without dragging the page builder or a database client in with it.

export type StoreProduct = {
  /** The store's own product id — what the merchant picks, and what the page stores. */
  id: string;
  name: string;
  /** The shop's three numbers, exactly as its own panel states them, each may be unstated (null). */
  price: number | null;
  salePrice: number | null;
  displayedPrice: number | null;
  currency: string | null;
  imageUrl: string | null;
  productUrl: string;
  /** A product that left the store is switched off, never deleted. */
  active: boolean;
};

export type UpsellPick =
  | { state: "manual" }
  | { state: "unavailable" }
  | { state: "picked"; name: string; price: number | null; href: string };

/**
 * What the upsell block should say, given the id the merchant picked and the catalogue read for her
 * workspace. `manual` keeps the typed lines; `unavailable` means the block is not printed at all.
 */
export function pickUpsell(productId: string | undefined | null, products: StoreProduct[] | undefined | null): UpsellPick {
  const id = String(productId ?? "").trim();
  if (!id) return { state: "manual" };
  const row = (products ?? []).find((product) => product.id === id);
  if (!row || !row.active) return { state: "unavailable" };
  return { state: "picked", name: row.name, price: row.displayedPrice, href: row.productUrl };
}

/** Why a picked product is not on the page, in the words the editor shows beside the field. */
export function upsellUnavailableNote(productId: string | undefined | null, products: StoreProduct[] | undefined | null): string {
  const id = String(productId ?? "").trim();
  if (!id) return "";
  const row = (products ?? []).find((product) => product.id === id);
  if (!row) return "المنتج مش موجود في المتجر — القسم مش هيظهر";
  if (!row.active) return "المنتج مخفي في المتجر — القسم مش هيظهر";
  return "";
}

/** The row as it comes back from the table. Numbers arrive as numbers or as numeric strings. */
export type StoreProductRow = {
  external_id: string | null;
  name: string | null;
  price: number | string | null;
  sale_price: number | string | null;
  displayed_price: number | string | null;
  currency: string | null;
  image_url: string | null;
  product_url: string | null;
  active: boolean | null;
};

/** One table row as the resolver reads it. A row with no store id cannot be picked, so it returns null. */
export function productFromRow(row: StoreProductRow): StoreProduct | null {
  const id = String(row.external_id ?? "").trim();
  if (!id) return null;
  const number = (value: number | string | null): number | null => {
    if (value === null || value === undefined || value === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  return {
    id,
    name: String(row.name ?? "").trim(),
    price: number(row.price),
    salePrice: number(row.sale_price),
    displayedPrice: number(row.displayed_price),
    currency: row.currency ?? null,
    imageUrl: row.image_url ?? null,
    productUrl: String(row.product_url ?? "").trim(),
    active: row.active !== false,
  };
}

/**
 * Which workspace the picker reads. The picker opens inside a page, so the page's own workspace wins:
 * a list read from one workspace while the page resolves its product in another is two answers to one
 * question, and the merchant sees an empty picker next to a page that clearly has a product. The
 * studio's cookie is the fallback for the case where no page is open yet.
 */
export function pickerWorkspace(
  pageWorkspace: string | null | undefined,
  cookieWorkspace: string | null | undefined,
): { workspaceId: string | null; source: "page" | "cookie" | "none" } {
  const page = String(pageWorkspace ?? "").trim();
  if (page) return { workspaceId: page, source: "page" };
  const cookie = String(cookieWorkspace ?? "").trim();
  if (cookie) return { workspaceId: cookie, source: "cookie" };
  return { workspaceId: null, source: "none" };
}
