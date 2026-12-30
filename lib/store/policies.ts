// The pages a store has to have: what it does about returns, how it ships, what it does with a
// customer's data, and the terms of a cash-on-delivery order.
//
// The text here is a starting point written from what the store already promises on every page — cash
// on delivery, shipping to every governorate, fourteen days to exchange — and nothing else. It does
// not invent a refund window, a courier, a company registration or an address: a policy page that
// states something the merchant never agreed to is worse than no policy page, because a customer can
// hold her to it.

export type PolicyKey = "returns" | "shipping" | "privacy" | "terms";

export type Policy = { key: PolicyKey; title: string; body: string };

export const POLICY_KEYS: PolicyKey[] = ["returns", "shipping", "privacy", "terms"];

export function isPolicyKey(value: string): value is PolicyKey {
  return (POLICY_KEYS as string[]).includes(value);
}

/** The store's own words for a policy, when it wrote any, and the standing text otherwise. */
export function policyText(key: PolicyKey, written: Record<string, unknown> | null | undefined, brand: string): string {
  const own = written?.[key];
  if (typeof own === "string" && own.trim().length > 0) return own.trim();
  return DEFAULT_POLICIES(brand)[key].body;
}

export function policyTitle(key: PolicyKey): string {
  return DEFAULT_POLICIES("")[key].title;
}

/** Every policy in the order the footer links them. */
export function policyList(written: Record<string, unknown> | null | undefined, brand: string): Policy[] {
  return POLICY_KEYS.map((key) => ({ key, title: policyTitle(key), body: policyText(key, written, brand) }));
}

function DEFAULT_POLICIES(brand: string): Record<PolicyKey, Policy> {
  // The brand name only goes in when the store actually has one. Printing a stand-in would put a word
  // nobody wrote into a policy the customer is asked to trust; without a name the sentence is simply
  // phrased without one.
  const name = brand.trim();
  return {
    returns: {
      key: "returns",
      title: "Returns & exchanges",
      body: [
        `We accept an exchange or a return within 14 days of delivery, as long as the product is unused and its packaging is intact.`,
        `If the product arrives damaged or is not what you ordered, message us with the order number and we cover the exchange.`,
        `A refund is issued once we receive and check the product, by the same payment route (a cash-on-delivery order is refunded in cash or by transfer).`,
        `Shipping paid on an order returned for a reason on our side comes back with it.`,
      ].join("\n\n"),
    },
    shipping: {
      key: "shipping",
      title: "Shipping & delivery",
      body: [
        name ? `${name} ships across Egypt, and everything is cash on delivery.` : `We ship across Egypt, and everything is cash on delivery.`,
        `The shipping price depends on the governorate and is shown before you confirm the order, never after.`,
        `We call the number you gave us before shipping to confirm. If the number does not answer more than once, the order waits until we reach you.`,
        `We do not announce a guaranteed delivery time before you confirm: the time is agreed on that call.`,
      ].join("\n\n"),
    },
    privacy: {
      key: "privacy",
      title: "Privacy policy",
      body: [
        `We collect your name, phone and address so we can deliver the order and call you about it, and we use them for the shop only.`,
        `We never sell your data and never share it with anyone except the courier delivering your order.`,
        `If you want your data deleted, message the shop and we delete it once no order is open.`,
      ].join("\n\n"),
    },
    terms: {
      key: "terms",
      title: "Terms & conditions",
      body: [
        `An order is confirmed after the confirmation call. If we cannot reach you on the number or address you gave, the order is cancelled.`,
        `The prices on the page are the final prices at the time of the order, and any discount is shown before you confirm.`,
        `Cash on delivery: you pay the courier on delivery. There is no online payment on this shop.`,
      ].join("\n\n"),
    },
  };
}

