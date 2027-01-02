// What an AddToCart event carries — and, more important, what it does not.
//
// `cart-client.tsx` and `purchase-once.tsx` already leave `value` out when the shop never recorded a
// price; this file is the same rule for the product page's button, which was the one place still
// sending `value: unit ?? 0`. A zero there is not a missing number, it is a claim: the ad platform reads
// it as a sale worth nothing and optimises the campaign on that, and every ROAS the merchant looks at
// afterwards is computed against it. A line with no price sends the event without the key.
import { moneyCode, type Money } from "../../lib/store/currency";
import { shownAmount } from "../../lib/store/money";

export type AddToCartData = {
  content_ids: string[];
  content_type: "product";
  currency: string;
  num_items: number;
  value?: number;
};

export function addToCartData(input: {
  productId: string;
  /** What one unit costs **in the shop's stored currency (the pound)**, or null when there is no price. */
  unit: number | null;
  /**
   * العملة زي ما الصفحة بتعرضها: كود، أو كود بسعر صرفه.
   *
   * متجر بيعرض بالدولار وبيخزّن بالجنيه كان بيبلّغ مبلغ الجنيه تحت كود الدولار — سلة ٥٠٠ ج.م بتتقرا
   * ٥٠٠ دولار، وكل حملة بتتحسّن على الرقم ده. المبلغ والكود لازم ييجوا من نفس المكان، فالتحويل بيحصل
   * هنا مرة واحدة لكل حدث.
   */
  currency: string | Money;
  quantity?: number;
}): AddToCartData {
  const quantity = input.quantity && input.quantity > 0 ? input.quantity : 1;
  const base: AddToCartData = {
    content_ids: [input.productId],
    content_type: "product",
    currency: moneyCode(input.currency),
    num_items: quantity,
  };
  // The key is absent, not null and not zero: both providers read an explicit 0 as a real amount.
  if (input.unit === null || !Number.isFinite(input.unit)) return base;
  const shown = shownAmount(input.unit, input.currency);
  if (shown === null) return base;
  return { ...base, value: shown * quantity };
}
