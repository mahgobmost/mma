// «مش بنوصّل» بتتقال للتاجر وللعميل في حالتين مختلفتين، والنتيجة إن الاتنين بيفهموا غلط.
//
// متجر لسه ما حطّش أي سعر شحن: العميل بيقرا «مش بنوصّل» فيفتكر إن المتجر مش بيوصل بلده، والتاجر
// بيفتكر إنه قفل محافظة وهو ما لمسش حاجة. الحقيقة إن المتجر لسه ما اتحطّش فيه سعر شحن — ودي حالة
// إعداد ناقص عند التاجر، مش قرار توصيل.
//
// الحالتين مختلفتين، فالرسالتين مختلفتين: جدول فاضي = «لسه محددتش سعر شحن»، ومحافظة مش موجودة في جدول
// فيه أسعار = «مش بنوصّل» (اختيار التاجر).
export type RateTable = Record<string, number | null | undefined> | null | undefined;

export type RateRefusal = { code: "shop_not_priced" | "no_rate" | "no_governorate"; message: string };

export function rateRefusal(governorate: string, rates: RateTable): RateRefusal {
  // محافظة مش مختارة: الرسالة كانت بتطلع «مش بنوصّل لمحافظة  دلوقتي» بفراغ مكان الاسم — جملة شحن
  // لخانة فاضية. السؤال الصح «اختار المحافظة».
  if (!String(governorate ?? "").trim()) {
    return { code: "no_governorate", message: "اختار المحافظة الأول — الشحن بيتحدد بيها." };
  }
  const keys = Object.keys(rates ?? {});
  if (keys.length === 0) {
    return {
      code: "shop_not_priced",
      message: `المتجر لسه محددش سعر شحن لمحافظة ${governorate} — السعر بيتحدد من إعدادات الشحن، وبعدها الأوردر بيكمل عادي.`,
    };
  }
  // «لمحافظة» مكتوبة كلمة واحدة: «لـ» ملزوقة في اسم عربي بتطلع «لـأتلانتس» على الشاشة.
  return { code: "no_rate", message: `مش بنوصّل لمحافظة ${governorate} دلوقتي — كلّمنا ونجهّزلك الشحن.` };
}
