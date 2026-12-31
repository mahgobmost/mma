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
  // Arabic, because the shop the customer is reading is Arabic. A policy in a language the reader did
  // not choose is a page she cannot agree to.
  return {
    returns: {
      key: "returns",
      title: "الاستبدال والاسترجاع",
      body: [
        `بنقبل الاستبدال أو الاسترجاع خلال 14 يوم من الاستلام، بشرط إن المنتج مستعملش وعلبته سليمة.`,
        `لو المنتج وصل تالف أو مش اللي طلبتيه، كلّمينا برقم الأوردر وإحنا بنتحمّل الاستبدال.`,
        `المبلغ بيرجع بعد ما نستلم المنتج ونراجعه، بنفس طريقة الدفع (أوردر الدفع عند الاستلام بيرجع كاش أو تحويل).`,
        `لو الشحن اتدفع على أوردر رجع لسبب من عندنا، بيرجع معاه.`,
      ].join("\n\n"),
    },
    shipping: {
      key: "shipping",
      title: "الشحن والتوصيل",
      body: [
        name ? `${name} بتشحن لكل محافظات مصر، والدفع عند الاستلام في كل الأوردرات.` : `بنشحن لكل محافظات مصر، والدفع عند الاستلام في كل الأوردرات.`,
        `سعر الشحن بيتحدد حسب المحافظة وبيظهر قبل ما تأكدي الأوردر، مش بعده.`,
        `بنكلّم الرقم اللي سبتيه قبل الشحن للتأكيد. لو الرقم مردّش أكتر من مرة، الأوردر بيستنى لحد ما نوصلّك.`,
        `مش بنوعد بميعاد توصيل مضمون قبل التأكيد: الميعاد بيتفق عليه في المكالمة.`,
      ].join("\n\n"),
    },
    privacy: {
      key: "privacy",
      title: "سياسة الخصوصية",
      body: [
        `بنجمع الاسم والموبايل والعنوان عشان نوصّل الأوردر ونكلّمك عليه، وبنسخدمهم في المتجر بس.`,
        `مش بنبيع بياناتك ولا بنشاركها مع حد غير شركة الشحن اللي بتوصّل الأوردر.`,
        `لو عايزة بياناتك تتمسح، كلّمينا وبنمسحها بعد ما يخلص أي أوردر مفتوح.`,
      ].join("\n\n"),
    },
    terms: {
      key: "terms",
      title: "الشروط والأحكام",
      body: [
        `الأوردر بيتأكد بعد مكالمة التأكيد. لو مقدرناش نوصلّك على الرقم أو العنوان اللي سبتيه، الأوردر بيتلغي.`,
        `الأسعار اللي على الصفحة هي الأسعار النهائية وقت الأوردر، وأي خصم بيظهر قبل التأكيد.`,
        `الدفع عند الاستلام: بتدفعي للمندوب وقت التسليم. مفيش دفع أونلاين في المتجر ده.`,
      ].join("\n\n"),
    },
  };
}

