"use server";
// Reading the bag's own products, by the ids the bag holds.
//
// The cart screen used to read the catalogue — the first hundred products of the shop — and then decide
// what was still for sale by looking the bag's lines up inside that window. A shop with more products
// than the window sold the first hundred and told the shopper the rest was «مش متوفر»: the window, not
// the shop, decided what could be bought. This reads exactly the ids the browser is holding, so a bag
// with the hundred and twentieth product of a hundred-and-fifty product shop prices and checks out.
//
// The browser holds the lines (ids and quantities only, in `localStorage`), so the ids have to come from
// there; a server action is the round trip that keeps the shop's keys on the server.
import { publicReader } from "../../lib/landing/public-reader";
import { storePage } from "../../lib/store/page";

export type CartProductRow = {
  id: string;
  name: string;
  price: number | null;
  sale_price: number | null;
  displayed_price: number | null;
  image_url: string | null;
  collection: string | null;
  currency: string | null;
  stock: number | null;
};

export type CartVariantRow = { id: string; product_id: string; label: string; price: number | null; stock: number | null };

export type CartReadResult = {
  /** Whether the read landed. A failed read is not «مفيش منتجات», and the screen must not say it is. */
  ok: boolean;
  products: CartProductRow[];
  variants: CartVariantRow[];
  /** The ids this call actually asked the database about, so the screen asks again for the rest and only
   *  for the rest: a bag of a hundred and fifty things is two reads, not one request with a long URL. */
  readIds: string[];
};

/**
 * How many ids one call reads.
 *
 * The list travels in the query string, and a request is not a place to spend the whole subrequest
 * budget on a bag of four hundred lines. The cap is a bag a shopper can carry, not a shelf: the screen
 * reads the remainder on its next pass.
 */
const CART_READ_LIMIT = 100;

/**
 * The products behind these ids, for this shop only.
 *
 * A product that is deleted or switched off is simply absent from the answer — that is how the screen
 * still tells «خرج من المتجر» apart from «مش في أول مية».
 */
export async function loadCartLines(slug: string, ids: string[]): Promise<CartReadResult> {
  const wanted = [...new Set(ids.filter((id) => typeof id === "string" && id.trim()).map((id) => id.trim()))].slice(0, CART_READ_LIMIT);
  if (!slug || !wanted.length) return { ok: true, products: [], variants: [], readIds: [] };
  const store = await storePage(slug);
  if (!store) return { ok: false, products: [], variants: [], readIds: wanted };
  const sb = publicReader();
  const read = await sb
    .from("store_products")
    .select("id,name,price,sale_price,displayed_price,image_url,collection,currency,stock")
    .in("id", wanted)
    .eq("workspace_id", store.workspace_id)
    .eq("active", true)
    .is("deleted_at", null);
  if (read.error) return { ok: false, products: [], variants: [], readIds: wanted };
  const products = (read.data ?? []) as CartProductRow[];
  const variantRead = products.length
    ? await sb
        .from("store_variants")
        .select("id,product_id,label,price,stock")
        .in("product_id", products.map((row) => row.id))
        .eq("active", true)
        .order("position")
    : { data: [] as CartVariantRow[] };
  return { ok: true, products, variants: ((variantRead.data ?? []) as CartVariantRow[]), readIds: wanted };
}
