// Where a product's stock actually lives.
//
// The bug this exists for: a shop had two counters for the same thing. Selling took stock off the option
// (`stock_movements.variant_id` = «أسود · M», 4 pieces), and the «عدّلي الكمية» button on the inventory
// screen wrote the product's own `stock`. The merchant added ten and believed she had ten more; the shop
// kept selling from the option that had four. That is stock sold that does not exist.
//
// So there is one level that moves, and it is the option's whenever the product has options. The product's
// own number is then a display total — a sum of its options, never a second place to type.
export type Variant = { id: string; label: string; stock: number | null };

export type Level = { kind: "variant" | "product"; id: string | null; label: string; stock: number | null };

export type Summary = {
  /** Which counter a sale moves. */
  movesFrom: "variants" | "product";
  /** The full total, or null when at least one moving level is not counted. */
  total: number | null;
  /**
   * The pieces that *are* counted — the sum of the levels with a number.
   *
   * «قطع في المخزون» is the number the merchant walks the shelf with, and an option nobody counted does
   * not make the four pieces beside it disappear: it makes the total partial, and the report says so
   * separately. Printing `total` alone said «٠ قطعة» over a shelf holding four.
   */
  counted: number | null;
  /** Every level that moves is counted (a null anywhere means «not counted», not zero). */
  tracked: boolean;
  /** Levels with no count: the hole the total is missing. */
  uncounted: number;
  levels: Level[];
};

export function stockLevels(product: { id: string; stock: number | null }, variants: Variant[]): Summary {
  if (!variants.length) {
    return {
      movesFrom: "product",
      total: product.stock,
      counted: product.stock,
      tracked: product.stock !== null,
      uncounted: product.stock === null ? 1 : 0,
      levels: [{ kind: "product", id: null, label: "المنتج", stock: product.stock }],
    };
  }
  const tracked = variants.every((variant) => variant.stock !== null);
  const counted = variants.reduce((sum, variant) => sum + (variant.stock ?? 0), 0);
  return {
    movesFrom: "variants",
    // A sum with a hole in it is not a total: one uncounted option makes the whole number unknown.
    total: tracked ? counted : null,
    counted,
    tracked,
    uncounted: variants.filter((variant) => variant.stock === null).length,
    levels: variants.map((variant) => ({ kind: "variant" as const, id: variant.id, label: variant.label, stock: variant.stock })),
  };
}

/**
 * Whether a change is aimed at the counter that actually moves.
 *
 * A product with options cannot be adjusted at the product level: that number is a display total, and
 * writing it moved nothing the shop sells from. The screen no longer offers it; this is the same rule on
 * the server, because a screen is not a guard.
 */
export function adjustmentTarget(variantCount: number, variantId: string | null): { ok: true } | { ok: false; code: string; message: string } {
  if (variantCount > 0 && !variantId) {
    return {
      ok: false,
      code: "variants_own_stock",
      message: "المنتج ده بيتحرك من خياراته — عدّلي الخيار نفسه. رقم المنتج مجموع للعرض بس، والكتابة فيه مش بتغيّر اللي بيتباع.",
    };
  }
  return { ok: true };
}

/**
 * The unit a movement moved.
 *
 * `fill_stock_movement_product` (BEFORE INSERT on `stock_movements`) fills `product_id` from `variant_id`,
 * so a movement on «أسود · M» carries **both** columns. Reading the unit as `product_id ?? variant_id`
 * therefore files every option's movement under the product: the product's own counter (usually empty)
 * collects pieces that were never there, and the option's pieces are counted twice. The unit is the
 * option first, and the product only when there is no option — same rule `stockLevels` applies above.
 */
export function unitKey(move: { product_id?: string | null; variant_id?: string | null }): string {
  return String(move.variant_id ?? move.product_id ?? "");
}
