// What a product update is allowed to write.
//
// The bug this file exists for: the row's toggle («وقّفيه / شغّليه») sent a slice of the product — name,
// price, sale price, image, collection, active, currency — and the route wrote every column, so the
// description, the gallery, the counted stock and the low-stock threshold came back as null. The
// merchant stopped a product to hide it and lost what she had written about it.
//
// The rule now: a field that is not in the payload is not written. Absent is not «empty» and it is not
// null; it means the screen did not touch it. Clearing a field is still possible — it is done by sending
// the field with an empty value, which is a different act and reads as one.
//
// Kept out of the route so the rule can be tested without a database: the route parses text and numbers,
// this file decides what survives.
import { shownPrice } from "@/lib/store/money";
import { parseMoney } from "@/lib/store/price";

export type ParsedProduct = {
  name: string;
  price: number | null;
  salePrice: number | null;
  currency: string;
  imageUrl: string;
  /** وصف الصورة الأساسية. فاضي معناه «مفيش وصف» — والرندر بيستخدم اسم المنتج. */
  imageAlt?: string;
  collection: string;
  description: string;
  images: string[];
  active: boolean;
  lowStockAt: number | null;
  stock: number | null;
  /** كود المنتج (SKU) — نص حر، وفاضي معناه «مفيش كود». اختياري عشان الشاشات اللي مابتبعتهوش. */
  sku?: string;
};

export type CurrentProduct = {
  name: string;
  price: number | null;
  sale_price: number | null;
  active: boolean;
  // The count and the threshold are part of what this write must leave behind: the read-back check used
  // to skip them, so a stock write the database refused read as a save.
  stock?: number | null;
  low_stock_at?: number | null;
};

export type ProductUpdate = {
  patch: Record<string, unknown>;
  /** What the row must read after the write, for the read-back check. */
  expected: {
    name: string;
    price: number | null;
    salePrice: number | null;
    displayed: number | null;
    active: boolean;
    stock: number | null;
    lowStockAt: number | null;
  };
};

/**
 * A price the shop may charge, or «not stated», or a refusal.
 *
 * Zero is a price and it is not one this shop sells at — a product at 0 takes orders for free — while an
 * empty box means «no price yet» and stays null. The sentence the merchant reads already said «رقم موجب»
 * while the code accepted 0; the two now agree.
 */
export function priceValue(value: unknown): number | null | "bad" {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return "bad";
  const amount = parseMoney(value);
  if (amount === null || amount <= 0) return "bad";
  return amount;
}

/** True only when the key was in the payload — an own property, not a value that happens to be null. */
export function sentField(input: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(input, key);
}

export function updateProduct(parsed: ParsedProduct, sent: (key: string) => boolean, current: CurrentProduct, at: string): ProductUpdate {
  const name = sent("name") && parsed.name ? parsed.name : current.name;
  const price = sent("price") ? parsed.price : current.price;
  const salePrice = sent("salePrice") ? parsed.salePrice : current.sale_price;

  const patch: Record<string, unknown> = { name, updated_at: at };
  if (sent("price")) patch.price = price;
  if (sent("salePrice")) patch.sale_price = salePrice;
  // The storefront prints `displayed_price` first, so it always follows the two numbers that survive this
  // write — and it follows the same rule the shop charges by: a «sale» that is not cheaper than the list
  // price is not a sale, so the list price wins. Left out, the column would keep pointing at a price the
  // row no longer has.
  const displayed = shownPrice({ price, sale_price: salePrice, displayed_price: null });
  patch.displayed_price = displayed;
  // A currency the payload leaves empty is «not stated» here: the row keeps the one it has rather than
  // being rewritten to the default because a screen sent null.
  if (sent("currency") && parsed.currency) patch.currency = parsed.currency;
  if (sent("imageUrl")) patch.image_url = parsed.imageUrl || null;
  if (sent("imageAlt")) patch.image_alt = (parsed.imageAlt ?? "").trim() || null;
  if (sent("collection")) patch.collection = parsed.collection || null;
  if (sent("description")) patch.description = parsed.description || null;
  if (sent("images")) patch.images = parsed.images;
  if (sent("active")) patch.active = parsed.active;
  if (sent("lowStockAt")) patch.low_stock_at = parsed.lowStockAt;
  if (sent("stock")) patch.stock = parsed.stock;
  // الكود: بيتبعت صريح بيتكتب، ولو فاضي بيتخزن null — مسافات لوحدها مش كود.
  if (sent("sku")) patch.sku = (parsed.sku ?? "").trim() || null;

  return {
    patch,
    expected: {
      name,
      price,
      salePrice,
      displayed,
      active: sent("active") ? parsed.active : current.active,
      // Absent is «the screen did not touch it», so the expectation is the row's own number — not null.
      stock: sent("stock") ? parsed.stock : (current.stock ?? null),
      lowStockAt: sent("lowStockAt") ? parsed.lowStockAt : (current.low_stock_at ?? null),
    },
  };
}
