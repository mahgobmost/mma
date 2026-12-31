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
export function policyText(key: PolicyKey, written: Record<string, unknown> | null | undefined, brand: string, returnsDays?: number | null): string {
  const own = written?.[key];
  if (typeof own === "string" && own.trim().length > 0) {
    // A returns policy the merchant wrote (or one our own earlier template wrote into her row) can carry a
    // number of its own. Two promises on one shop is worse than none: the setting wins, the hand-typed number
    // is replaced by it, and with no setting the sentence that promises a window comes out.
    return key === "returns" ? windowInOwnWords(own.trim(), returnsDays) : own.trim();
  }
  return DEFAULT_POLICIES(brand, returnsDays)[key].body;
}

/** Every spelling of a day count in one policy line: `14 يوم`, `١٤ يوم`, `14 يوماً`. */
const DAY_COUNT = /(\d+|[٠-٩]+)\s*يوم/g;

/**
 * One window, from the setting.
 *
 * The stored text may say «خلال ١٤ يوم» while the shop's setting says 30 — the customer reads two different
 * promises on the same store. With a setting, every day count becomes that number, in Latin digits like every
 * other number in the shop. Without one, the sentence that promised a window is removed rather than guessed at.
 */
export function windowInOwnWords(text: string, returnsDays?: number | null): string {
  const days = typeof returnsDays === "number" && Number.isFinite(returnsDays) && returnsDays > 0 ? Math.round(returnsDays) : null;
  // Her own words may say nothing about a window while her setting names one. The page then promised a
  // return and printed no number, and the badge two lines above said «استرجاع خلال 14 يوم» — so the window
  // is added as its own line, from the setting and nothing else.
  if (days !== null && !new RegExp(DAY_COUNT.source).test(text)) {
    return `${text}\n\nالاسترجاع خلال ${days} يوم من الاستلام.`;
  }
  const paragraphs = text.split(/\n{2,}/);
  const kept = paragraphs
    .map((paragraph) => {
      if (!DAY_COUNT.test(paragraph)) {
        DAY_COUNT.lastIndex = 0;
        return paragraph;
      }
      DAY_COUNT.lastIndex = 0;
      if (days === null) return "";
      return paragraph.replace(DAY_COUNT, `${days} يوم`);
    })
    .filter((paragraph) => paragraph.trim().length > 0);
  return kept.join("\n\n");
}

export function policyTitle(key: PolicyKey): string {
  return DEFAULT_POLICIES("", null)[key].title;
}

/** Every policy in the order the footer links them. */
export function policyList(written: Record<string, unknown> | null | undefined, brand: string, returnsDays?: number | null): Policy[] {
  return POLICY_KEYS.map((key) => ({ key, title: policyTitle(key), body: policyText(key, written, brand, returnsDays) }));
}

function DEFAULT_POLICIES(brand: string, returnsDays?: number | null): Record<PolicyKey, Policy> {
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
        // The window is the merchant's setting. Without one the page does not promise a number at all: a
        // policy that states a period she never agreed to is a period a customer can hold her to.
        returnsDays && Number.isFinite(Number(returnsDays)) && Number(returnsDays) > 0
          ? `بنقبل الاستبدال أو الاسترجاع خلال ${Math.round(Number(returnsDays))} يوم من الاستلام، بشرط إن المنتج مستعملش وعلبته سليمة.`
          : `الاستبدال أو الاسترجاع بنتفق عليه معاك قبل ما تبعته — كلّمنا برقم الأوردر وإحنا بنرتّبها.`,
        `لو المنتج وصل تالف أو مش اللي طلبته، كلّمنا برقم الأوردر وإحنا بنتحمّل الاستبدال.`,
        `المبلغ بيرجع بعد ما نستلم المنتج ونراجعه، بنفس طريقة الدفع (أوردر الدفع عند الاستلام بيرجع كاش أو تحويل).`,
        `لو الشحن اتدفع على أوردر رجع لسبب من عندنا، بيرجع معاه.`,
      ].join("\n\n"),
    },
    shipping: {
      key: "shipping",
      title: "الشحن والتوصيل",
      body: [
        name ? `${name} بتشحن لكل محافظات مصر، والدفع عند الاستلام في كل الأوردرات.` : `بنشحن لكل محافظات مصر، والدفع عند الاستلام في كل الأوردرات.`,
        `سعر الشحن بيتحدد حسب المحافظة وبيظهر قبل ما تأكد الأوردر، مش بعده.`,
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
        `لو عايز بياناتك تتمسح، كلّمنا وبنمسحها بعد ما يخلص أي أوردر مفتوح.`,
      ].join("\n\n"),
    },
    terms: {
      key: "terms",
      title: "الشروط والأحكام",
      body: [
        `الأوردر بيتأكد بعد مكالمة التأكيد. لو مقدرناش نوصلّك على الرقم أو العنوان اللي سبتيه، الأوردر بيتلغي.`,
        `الأسعار اللي على الصفحة هي الأسعار النهائية وقت الأوردر، وأي خصم بيظهر قبل التأكيد.`,
        `الدفع عند الاستلام: بتدفع للمندوب وقت التسليم. مفيش دفع أونلاين في المتجر ده.`,
      ].join("\n\n"),
    },
  };
}

