// كود الرفض → الرسالة اللي العميل بيقراها. مكان واحد، عشان كل شاشة ماتكتبش نصها.
//
// الأكواد دي بتيجي من القاعدة (`0312` للكوبون، `0314` للشحن). الرسالة هنا **مش تشخيص للتاجر**:
// دي جملة لعميل واقف على السلة، فبتقول إيه اللي حصل وإيه اللي يعمله، من غير أسماء جداول ولا أعمدة.
export const REFUSAL_MESSAGES: Record<string, string> = {
  coupon_not_found: "الكوبون ده مش موجود — راجع الكود تاني.",
  coupon_inactive: "الكوبون مش متاح حاليًا.",
  coupon_not_started: "الكوبون لسه مابدأش.",
  coupon_expired: "الكوبون انتهى.",
  coupon_min_total: "الكوبون محتاج أوردر بحد أدنى — زوّد البضاعة أو شيل الكود.",
  coupon_exhausted: "الكوبون خلص — مفيش استخدامات متبقية.",
  coupon_refused: "الكود ده ماتقبلش على الأوردر ده.",
  shipping_rate_missing: "الشحن مش متاح للمحافظة دي — كلّم المتجر وهو يظبطه.",
  no_rate: "مش بنوصّل للمحافظة دي دلوقتي — كلّمنا ونجهّزلك الشحن.",
  shop_not_priced: "المتجر لسه محددش سعر شحن — كلّم المتجر وهو يظبطه.",
};

/** رسالة العميل للكود، وإلا رسالة السيرفر نفسها، وإلا الجملة اللي الشاشة بتبعتها. */
export function refusalMessage(code: string, serverMessage: string, fallback: string): string {
  const known = REFUSAL_MESSAGES[String(code ?? "").trim()];
  if (known) return known;
  const said = String(serverMessage ?? "").trim();
  return said || fallback;
}

/** كود الكوبون بيتعامل معاملة الكوبون في الشاشة (خانة الكود) مش معاملة رسالة عامة. */
export function isCouponCode(code: string): boolean {
  return /^coupon_/.test(String(code ?? "").trim());
}

/** كود الشحن بيخص خانة المحافظة. */
export function isShippingCode(code: string): boolean {
  return ["shipping_rate_missing", "no_rate", "shop_not_priced"].includes(String(code ?? "").trim());
}
