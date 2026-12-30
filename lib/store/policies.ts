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
  // The brand name only goes in when the store actually has one. Printing «المتجر» as a stand-in
  // would put a word nobody wrote into a policy the customer is asked to trust; without a name the
  // sentence is simply phrased without one.
  const name = brand.trim();
  return {
    returns: {
      key: "returns",
      title: "الاستبدال والاسترجاع",
      body: [
        `بنقبل استبدال أو استرجاع خلال ١٤ يوم من استلام الأوردر، بشرط إن المنتج يكون في حالته الأصلية وعلبته سليمة.`,
        `لو المنتج وصل تالف أو مش زي اللي طلبتيه، كلّمينا على نفس رقم الأوردر وهنستبدله على حسابنا.`,
        `الاسترجاع بيتم بعد ما نستلم المنتج ونراجعه، والفلوس بترجع بنفس طريقة الدفع (الدفع عند الاستلام بيرجع كاش أو تحويل).`,
        `الشحن اللي اتدفع على أوردر مرتجع لسبب من عندنا بيرجع معاه.`,
      ].join("\n\n"),
    },
    shipping: {
      key: "shipping",
      title: "سياسة الشحن والتوصيل",
      body: [
        name ? `«${name}» بيشحن لكل محافظات مصر، والدفع عند الاستلام.` : `بنشحن لكل محافظات مصر، والدفع عند الاستلام.`,
        `سعر الشحن بيتحدد حسب المحافظة وبيظهر لك قبل ما تأكدي الأوردر — مش بعديه.`,
        `بنكلمك على الرقم اللي كتبتيه قبل الشحن للتأكيد. لو الرقم مش بيرد أكتر من مرة، الأوردر بيتأجل لحد ما نوصلك.`,
        `مفيش موعد تسليم مضمون بنعلنه قبل التأكيد: الموعد بيتفق عليه في المكالمة.`,
      ].join("\n\n"),
    },
    privacy: {
      key: "privacy",
      title: "سياسة الخصوصية",
      body: [
        `بنجمع الاسم والموبايل والعنوان عشان نوصّل الأوردر ونكلمك بشأنه، وبنستخدمهم في حاجات المتجر بس.`,
        `مبنبيعش بياناتك ولا بنشاركها مع حد غير شركة الشحن اللي بيوصّل أوردرك.`,
        `لو عايزة بياناتك تتمسح، كلّمينا على رقم المتجر وهنمسحها بعد ما نخلص أي أوردر مفتوح.`,
      ].join("\n\n"),
    },
    terms: {
      key: "terms",
      title: "الشروط والأحكام",
      body: [
        `الأوردر بيتأكد بعد مكالمة التأكيد. لو مقدرناش نوصلك على الرقم أو العنوان اللي كتبتيه، الأوردر بيتلغي.`,
        `الأسعار اللي على الصفحة هي الأسعار النهائية وقت الطلب، وأي خصم بيظهر قبل تأكيد الأوردر.`,
        `الدفع عند الاستلام: بتدفعي للمندوب وقت التسليم، ومفيش دفع أونلاين على المتجر ده.`,
      ].join("\n\n"),
    },
  };
}
