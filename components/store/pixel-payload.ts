// What an AddToCart event carries — and, more important, what it does not.
//
// `cart-client.tsx` and `purchase-once.tsx` already leave `value` out when the shop never recorded a
// price; this file is the same rule for the product page's button, which was the one place still
// sending `value: unit ?? 0`. A zero there is not a missing number, it is a claim: the ad platform reads
// it as a sale worth nothing and optimises the campaign on that, and every ROAS the merchant looks at
// afterwards is computed against it. A line with no price sends the event without the key.
export type AddToCartData = {
  content_ids: string[];
  content_type: "product";
  currency: string;
  num_items: number;
  value?: number;
};

export function addToCartData(input: {
  productId: string;
  /** What one unit costs, or null when the shop never recorded a price for it. */
  unit: number | null;
  /** The shop's own currency: a shop selling in dollars must not report EGP. */
  currency: string;
  quantity?: number;
}): AddToCartData {
  const quantity = input.quantity && input.quantity > 0 ? input.quantity : 1;
  const base: AddToCartData = {
    content_ids: [input.productId],
    content_type: "product",
    currency: input.currency,
    num_items: quantity,
  };
  // The key is absent, not null and not zero: both providers read an explicit 0 as a real amount.
  if (input.unit === null || !Number.isFinite(input.unit)) return base;
  return { ...base, value: input.unit * quantity };
}
