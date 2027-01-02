// ربح الأوردر: اللي فضل في جيب التاجر بعد التكلفة والشحن وعمولة التحصيل.
//
// الرقم اللي التاجر بياخد عليه قراره مش «الإيراد» — الإيراد بيكبر مع كل أوردر، والربح هو اللي
// بيقوله إذا كان الأوردر ده كسبان ولا لأ. عشان كده الحساب هنا صريح: الإيراد الصافي (المحصّل ناقص
// المردود، من `lib/cod/revenue.ts`) − تكلفة المنتجات اللي اتباعت − الشحن − عمولة التحصيل.
//
// وكل مكوّن ناقص مش بيبقى صفر: الأوردر اللي تكلفته مش مسجّلة هامشه «مش مقاس» وبيتسمى السبب، لأن
// صفر معناه «الأوردر كسب كل فلوسه» — وده كلام مش حقيقي. المجاميع بتجمع المقاس بس، وبتقول كام أوردر
// اتشال من المجموع.
//
// الملف ده حسبة نقية: مفيش قاعدة بيانات ولا شاشة. الراوت بيقرا الصفوف، والشاشة بترسم الناتج.

const round = (value: number) => Math.round(value * 100) / 100;

/** إعدادات المال للمساحة: نسبة عمولة التحصيل والمبلغ الثابت. `null` معناه «مش متظبط»، مش صفر. */
export type FinanceSettings = {
  cod_fee_percent: number | null;
  cod_fee_fixed: number | null;
};

/** أوردر واحد بالمدخلات اللي الحساب محتاجها. */
export type ProfitOrder = {
  order_id: string;
  /** صافي المحصّل للأوردر: المحصّل ناقص المردود. Null لما الأوردر لسه ماتحصّلش. */
  collected: number | null;
  /**
   * المحصّل **قبل** المردود. العمولة بتتحسب على اللي اتحصّل، مش على الصافي: شركة الشحن بتاخد نسبتها
   * من الفلوس اللي قبضتها، واللي رجع للعميل مردود بيتحسب لوحده.
   */
  collectedGross?: number | null;
  /** المبلغ اللي رجع للعميل على الأوردر ده، لما يكون مسجّل. غيابه = مفيش مردود معروف. */
  refunded?: number | null;
  /** سبب إن `collected` مش معروف، لما يكون السبب مش «لسه ماتحصّلش» (مثلًا مردود بمبلغ مش مسجّل). */
  collectedNote?: string | null;
  /** تكلفة المنتجات اللي اتباعت: مجموع كمية × تكلفة منتجها. Null لما منتج مش مسعّر. */
  cost: number | null;
  /** الشحن اللي العميل دفعه. Null لما مش مسجّل. */
  shipping: number | null;
  /**
   * تكلفة الشحن الفعلية اللي شركة الشحن خدتها (`landing_orders.shipping_cost`, ميجريشن 0336).
   * Null = مش مسجّلة — والتقرير ساعتها بيخصم اللي العميل دفعه **وبيقول كده**، لأن الفرق بين الاتنين
   * مكسب وهمي على كل أوردر.
   */
  carrierCost?: number | null;
  /**
   * العمولة اللي اتسجلت على الأوردر وقت التحصيل (`landing_orders.fee`). دي النسخة الصح: العمولة
   * اتفاق بيتغير، وحساب أوردر قديم بإعداد النهاردة رقم غلط بثقة. Null على الأوردرات اللي اتصلت قبل
   * ما العمولة تتسجل، والتقرير ساعتها بيستخدم الإعداد الحالي **وبيقول إنه عمل كده**.
   */
  recordedFee?: number | null;
};

export type ProfitLine = ProfitOrder & {
  /** عمولة التحصيل: المسجّلة على الأوردر، أو المحسوبة بإعداد النهاردة. Null لما مفيش ولا واحدة. */
  codFee: number | null;
  /** من فين جت العمولة: الأوردر نفسه، أو إعداد المساحة الحالي. */
  feeSource: "order" | "settings" | null;
  /** جملة الشاشة عن مصدر العمولة، أو سبب غيابها. */
  feeNote: string;
  /** اللي فضل، أو null لو أي مكوّن مش معروف. */
  margin: number | null;
  /**
   * الهامش محسوب على إيه: تكلفة الشحن الفعلية، أو الشحن اللي اتحصّل من العميل. التاني **مش ربح**،
   * وبيتسمى على الشاشة «هامش بعد الشحن المحصّل».
   */
  marginBasis: "carrier_cost" | "collected_shipping" | null;
  /** أسماء المكوّنات الناقصة، بالعربي، للشاشة. */
  missing: string[];
};

export type ProfitReport = {
  lines: ProfitLine[];
  totals: {
    /**
     * كل رقم بيتجمع على الأوردرات اللي **المكوّن ده** فيها معروف، مش على تقاطع كل المكوّنات.
     * `null` لما مفيش ولا أوردر معروف فيه — «مش مقاس» مش «0.00».
     *
     * التقاطع كان بيخلي «الصافي المحصّل» «مش مقاس» لمجرد إن تكلفة منتج واحد مش مسجّلة: رقم معروف
     * بالكامل بيتخبى ورا نقص في مكوّن تاني.
     */
    collected: number | null;
    cost: number | null;
    shipping: number | null;
    codFee: number | null;
    margin: number | null;
    /** عدد الأوردرات اللي الهامش اتحسب فيها، واللي اتشالت. */
    measured: number;
    unmeasured: number;
    /** كل رقم مغطي كام أوردر — المقام اللي بيتكتب جنبه على الشاشة. */
    covered: { collected: number; cost: number; shipping: number; codFee: number; margin: number };
    /**
     * مصدر العمولة: كام أوردر عمولته **مسجّلة عليه** (اللي الشركة خدته فعلًا)، وكام واحد محسوب
     * بإعداد الشحن. الإعداد تقدير، والفرق بينه وبين المسجّل مكسب وهمي — فالعددين بيتقالوا.
     */
    feeRecorded: number;
    feeFromSettings: number;
  };
};

/**
 * عمولة التحصيل لأوردر.
 *
 * نسبة ٠ ومبلغ ثابت ٠ إعداد صحيح (شركة الشحن مش بتاخد عمولة) وبيرجّع ٠. الإعداد الغايب
 * (`null`) بيرجّع `null` بسبب مسمّى — لأن «مش متظبط» و«مجانًا» مش نفس الحكاية.
 */
export function codFee(collected: number | null, settings: FinanceSettings): { value: number | null; reason: string | null } {
  if (collected === null || !Number.isFinite(collected)) {
    return { value: null, reason: "الأوردر لسه ماتحصّلش" };
  }
  const percent = settings.cod_fee_percent;
  const fixed = settings.cod_fee_fixed;
  if (percent === null && fixed === null) {
    return { value: null, reason: "عمولة التحصيل مش متظبطة (نسبة أو مبلغ ثابت)" };
  }
  // نص إعداد مش إعداد: نسبة من غير مبلغ ثابت (أو العكس) معناها إن التاجر لسه بيظبطها، والحساب بيها
  // بيطلع عمولة أقل من الحقيقة — فبتتقال «مش مقاسة» بدل ما تتحسب بصفر.
  if (percent === null || fixed === null) {
    return { value: null, reason: percent === null ? "مبلغ التحصيل الثابت مش متظبط" : "نسبة التحصيل مش متظبطة" };
  }
  const fromPercent = (collected * percent) / 100;
  const fromFixed = fixed;
  return { value: round(fromPercent + fromFixed), reason: null };
}

/** أوردر واحد: الهامش وأسباب نقصه. */
export function orderProfit(order: ProfitOrder, settings: FinanceSettings): ProfitLine {
  const missing: string[] = [];
  if (order.collected === null) missing.push(order.collectedNote ?? "المحصّل");
  if (order.cost === null) missing.push("تكلفة المنتجات");
  if (order.shipping === null) missing.push("الشحن");

  // العمولة المسجّلة على الأوردر أولًا. الإعداد الحالي بديل، ومكتوب إنه بديل.
  const recorded = typeof order.recordedFee === "number" && Number.isFinite(order.recordedFee) ? order.recordedFee : null;
  // العمولة على المحصّل قبل المردود: ١٠٠٠ متحصّل ومردود ٣٠٠ بنسبة ٢.٥٪ = ٢٥ مش ١٧.٥.
  // العمولة على المحصّل **قبل** المردود. لما الإجمالي مش مسجّل بس مفيش مردود، الصافي = الإجمالي فالسقوط
  // عليه صح. ولما فيه مردود والإجمالي مش مسجّل، الصافي **أقل** من الإجمالي: العمولة على الصافي بتطلع
  // أقل من الحقيقة والربح بيطلع أعلى (١٠٠٠ متحصّل ومردود ٣٠٠ بنسبة ٢.٥٪ = ٢٥ مش ١٧.٥) — ساعتها مجهول.
  const refundedAmount = typeof order.refunded === "number" && Number.isFinite(order.refunded) ? order.refunded : 0;
  const feeBase = order.collectedGross ?? (refundedAmount > 0 ? null : order.collected);
  const fromSettings = codFee(feeBase, settings);
  const feeValue = recorded ?? fromSettings.value;
  const feeSource: ProfitLine["feeSource"] = recorded !== null ? "order" : fromSettings.value !== null ? "settings" : null;
  const feeNote =
    recorded !== null
      ? "العمولة المسجّلة على الأوردر وقت التحصيل"
      : fromSettings.value !== null
        ? "العمولة محسوبة بإعداد المساحة النهاردة — الأوردر اتصل قبل ما العمولة تتسجل على الأوردر"
        : (fromSettings.reason ?? "عمولة التحصيل مش معروفة");
  if (feeValue === null) missing.push("عمولة التحصيل");

  const carrier = typeof order.carrierCost === "number" && Number.isFinite(order.carrierCost) ? order.carrierCost : null;
  const shippingUsed = carrier ?? order.shipping;
  const margin =
    order.collected !== null && order.cost !== null && shippingUsed !== null && feeValue !== null
      ? round(order.collected - order.cost - shippingUsed - feeValue)
      : null;

  return {
    ...order,
    codFee: feeValue,
    feeSource,
    feeNote,
    margin,
    marginBasis: margin === null ? null : carrier !== null ? "carrier_cost" : "collected_shipping",
    missing,
  };
}

/** التقرير: كل أوردر بسطوره، ومجاميع على المقاس بس. */
export function profitReport(orders: ProfitOrder[], settings: FinanceSettings): ProfitReport {
  const lines = orders.map((order) => orderProfit(order, settings));
  const measured = lines.filter((line) => line.margin !== null);
  const sumOf = (pick: (line: ProfitLine) => number | null): { value: number | null; orders: number } => {
    const known = lines.map(pick).filter((value): value is number => typeof value === "number" && Number.isFinite(value));
    return { value: known.length === 0 ? null : round(known.reduce((a, b) => a + b, 0)), orders: known.length };
  };
  const collected = sumOf((line) => line.collected);
  const cost = sumOf((line) => line.cost);
  const shipping = sumOf((line) => line.shipping);
  const codFee = sumOf((line) => line.codFee);
  const margin = sumOf((line) => line.margin);

  return {
    lines,
    totals: {
      collected: collected.value,
      cost: cost.value,
      shipping: shipping.value,
      codFee: codFee.value,
      margin: margin.value,
      measured: margin.orders,
      unmeasured: lines.length - margin.orders,
      covered: {
        collected: collected.orders,
        cost: cost.orders,
        shipping: shipping.orders,
        codFee: codFee.orders,
        margin: margin.orders,
      },
      feeRecorded: lines.filter((line) => line.feeSource === "order").length,
      feeFromSettings: lines.filter((line) => line.feeSource === "settings").length,
    },
  };
}
