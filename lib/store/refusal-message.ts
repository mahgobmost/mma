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
  // فرق تقريب بين الخصم وقيمة الكوبون: العميل مالوش ذنب، والجملة تقول إن الكود ما اتقبلش.
  coupon_rounding: "الكود مااتقبلش على السلة دي — جرّب تاني، ولو اتكرر كلّمنا على واتساب.",
  // القاعدة رفضت البيانات اللي جاية مع الطلب: العميل مالوش فيها، والرسالة ماتكشفش تفاصيل داخلية.
  order_refused_by_policy: "الأوردر ماتسجّلش — كلّمنا على واتساب ونسجّله لك.",
  order_write_failed: "الأوردر ماتسجّلش — جرّب تاني أو كلّمنا على واتساب.",
  sold_out: "الصنف ده خلص من المخزن — شيله من السلة أو قلّل الكمية.",
  blocked_phone: "الرقم ده مش بنقدر نستقبل منه أوردر — كلّمنا على واتساب.",
  schema_out_of_date: "المتجر محتاج تحديث بسيط من صاحبه — جرّب تاني بعد شوية.",
  order_total_mismatch: "الإجمالي اتغيّر وإنت بتأكد — راجع السلة وجرّب تاني.",
  order_refused_by_constraint: "الأوردر ماتسجّلش — راجع البيانات وجرّب تاني.",
  too_many_orders: "فيه أوردرات كتير من الرقم ده في وقت قصير — جرّب بعد شوية.",
};

/**
 * نص تقني مش رسالة عميل: كود بـ`snake_case`، أو `42501`، أو اسم عمود، أو `_exceeds_`.
 * العميل شاف مرة «`discount_exceeds_coupon` الكوبون BARKA10 قيمته 38.50 والمطلوب خصمه 39.00» —
 * ده تشخيص للتاجر، مش جملة لسلة.
 */
export function looksTechnical(text: string): boolean {
  const value = String(text ?? "");
  return (
    /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/.test(value) ||
    /\b\d{5}\b/.test(value) ||
    /_exceeds_|::|\bcolumn\b|\bconstraint\b|\bnull\b/i.test(value)
  );
}

/** رسالة العميل للكود، وإلا رسالة السيرفر نفسها، وإلا الجملة اللي الشاشة بتبعتها. */
export function refusalMessage(code: string, serverMessage: string, fallback: string): string {
  const said = String(serverMessage ?? "").trim();
  const customerSaid = said && !looksTechnical(said) ? said : "";
  // كود الكوبون: `couponCheck` بيرجّع السبب بالرقم (البضاعة كام، ناقص كام، الاستخدامات خلصت،
  // استخدمتيه قبل كده). الجملة العامة «الكود ده ماتقبلش» بتقول للعميل إن فيه مشكلة ومش بتقوله
  // يعمل إيه — فالسبب المحدد بياخد الأولوية، والجملة العامة تبقى شبكة أمان لما السبب مش متاح.
  const known = REFUSAL_MESSAGES[String(code ?? "").trim()];
  // السبب المحدد بياخد الأولوية **لما الكود مالوش جملة مكتوبة**، أو لما المكتوب هو الجملة العامة
  // (`coupon_refused`). الكود اللي ليه جملة محددة — زي «الكوبون انتهى» — بيفضل عليها: الجملة
  // المكتوبة اتراجعت، ونص السيرفر ممكن يكون أطول وأقل وضوحًا.
  const generic = REFUSAL_MESSAGES.coupon_refused;
  if (isCouponCode(code) && customerSaid && (!known || known === generic)) return customerSaid;
  if (known) return known;
  if (customerSaid) return customerSaid;
  return fallback;
}

/** كود الكوبون بيتعامل معاملة الكوبون في الشاشة (خانة الكود) مش معاملة رسالة عامة. */
export function isCouponCode(code: string): boolean {
  return /^coupon_/.test(String(code ?? "").trim());
}

/** كود الشحن بيخص خانة المحافظة. */
export function isShippingCode(code: string): boolean {
  return ["shipping_rate_missing", "no_rate", "shop_not_priced"].includes(String(code ?? "").trim());
}
