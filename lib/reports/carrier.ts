// كشف شركة الشحن: كل أوردر متسلّم، والفلوس اللي الشركة مستحقة عليها، والصافي اللي المفروض يوصل للتاجر.
//
// الكشف سؤال مختلف عن تقرير الأرباح: هناك بندور «التاجر كسب كام»، وهنا بندور «شركة الشحن لسه عندها كام
// من فلوسي». عشان كده كل صف فيه تلات أرقام — المحصّل من العميل، وأجرة التوصيل، والعمولة — والصافي هو
// اللي المفروض يتورّد.
//
// كل رقم ناقص بيطلع `null` بسببه، مش صفر: أجرة توصيل مش مسجّلة لمحافظة معناها «مش عارف الشركة بتاخد كام»،
// و«صفر» هنا معناها إن الشحنة وصلت ببلاش — وده كلام مش حقيقي. والمجاميع بتجمع الصفوف المقاسة بس،
// وبتقول كام صف اتشال.
//
// الحساب نقّي: الراوت بيقرا الأوردرات وأسعار المحافظات والإعداد، والملف ده بيحسب. الاختبار بيغطي
// الصف الواحد والمجموع، والراوت بيثبت إن مجموع الصفوف = مجموع الكشف.

import { codFee, type FinanceSettings } from "./profit";

const round = (value: number) => Math.round(value * 100) / 100;

export type CarrierOrder = {
  order_id: string;
  /** حالة الأوردر — الكشف بيمشي على الشحنات اللي الشركة شالتها، مش على «اتسلّم» بس. */
  status?: string;
  /** محافظة الأوردر — المفتاح اللي أجرة التوصيل بتتقرا بيه. */
  governorate: string | null;
  /** الكاش اللي الشركة حصّلته من العميل. Null لما الأوردر ماتحصّلش. */
  collected: number | null;
  /** العمولة المسجّلة على الأوردر وقت التحصيل، لو اتسجلت. */
  recordedFee?: number | null;
};

export type CarrierLine = CarrierOrder & {
  /** أجرة التوصيل المستحقة للشركة من جدول أسعار المحافظات. */
  deliveryFee: number | null;
  /** عمولة التحصيل: المسجّلة على الأوردر، أو إعداد المساحة. */
  commission: number | null;
  commissionSource: "order" | "settings" | null;
  /** الصافي اللي المفروض يتحوّل للتاجر = المحصّل − الأجرة − العمولة. */
  netToShop: number | null;
  missing: string[];
  /** الكاش المسجّل على الأوردر زي ما هو في الداتا — بيتعرض في كارت المرتجعات للمراجعة، ومش داخل الحساب. */
  recordedCollected: number | null;
  /**
   * أوردر رجع للعميل ومتسجل عليه تحصيل. الرقم داخل في الكشف زي ما هو مسجّل — بس الصف بيقول الحكاية
   * بدل ما يخبيها: يا إما الداتا غلط، يا إما الشركة حصّلت والعميل رجع البضاعة. القرار قرار صاحب النظام،
   * والشاشة بتعرض الحالتين لحد ما يتقرر.
   */
  collectedOnReturn: boolean;
};

/** الحالات اللي الشحنة رجعت فيها للعميل — الشركة شالتها وراحت وجات. */
const RETURN_STATES = ["returned", "shipment_returned", "return_requested", "returning"];

export type CarrierStatement = {
  lines: CarrierLine[];
  totals: {
    collected: number;
    deliveryFee: number;
    commission: number;
    netToShop: number;
    measured: number;
    unmeasured: number;
    /** محافظات ظهرت في الكشف وملها سعر — الكشف مش مقاس لحد ما تتسجل. */
    governoratesWithoutRate: string[];
    /** أوردرات رجعت للعميل ومتسجل عليها تحصيل — بره حساب الصافي، ومعروضة للمراجعة. */
    collectedOnReturn: number;
    collectedOnReturnAmount: number;
    /** عدد الشحنات المرتجعة، وأجرتها اللي بتفضل على التاجر. */
    returnedParcels: number;
    returnedFees: number;
    /** مرتجعات مالهاش أجرة مسجّلة: الرقم فوق ناقص بالعدد ده، ومش صفر. */
    returnedFeesUnmeasured: number;
  };
};

/**
 * صف واحد.
 *
 * `rate` هي أجرة المحافظة من `shipping_rates`. `undefined` = مفيش سعر للمحافظة، و`null` = صف موجود
 * والسعر مش مسجّل — الاتنين «مش معروف»، والفرق بينهم إن التاني بيتقال في قايمة المحافظات الناقصة.
 */
/**
 * «المحصّل» في كشف شركة الشحن: الكاش اللي الشركة بتقول إنها حصّلته.
 *
 * **مش** نفس «اتحصّل» في باقي الشاشات، وده مقصود: الشاشات بتسأل «فلوس المتجر دخلت ولا لأ» (وحالتها
 * `payment_status`)، والكشف بيسأل «الشركة ماسكة كام في إيدها». الرقم هو `cod_collected` المسجّل على
 * الأوردر. مفيش مسجّل → `null`، ومش إجمالي الأوردر: الإجمالي مش كاش في إيد الشركة.
 */
export function carrierCollected(order: CarrierOrder): number | null {
  // **الأوردر المرتجع بيتشال من الصافي** (قرار صاحب النظام): العميل خد فلوسه والبضاعة رجعت، فمينفعش
  // يتحسب إن الشركة مدينة بيه. أجرة شحنه بتفضل على التاجر، والصف بيفضل ظاهر في كارت منفصل عشان الداتا
  // الغلط ما تختفيش.
  if (isReturnState(order.status)) return null;
  return typeof order.collected === "number" && Number.isFinite(order.collected) ? round(order.collected) : null;
}

/** الحالة «رجع» بأي صيغة من صيغ المكتب. */
export function isReturnState(status: string | undefined): boolean {
  return RETURN_STATES.includes((status ?? "").trim().toLowerCase());
}

/**
 * «الصافي» اللي المفروض يتحوّل للتاجر: المحصّل − أجرة المحافظة − العمولة.
 *
 * الثلاثة لازم يكونوا معروفين. ناقص واحد → `null`. مش بنحسب «المحصّل − الأجرة» ونسيب العمولة، لأن
 * الصافي الناتج بيبقى أعلى من الحقيقة والتاجر بيطالب بفلوس مش من حقه.
 */
export function carrierNet(collected: number | null, deliveryFee: number | null, commission: number | null): number | null {
  if (collected === null || deliveryFee === null || commission === null) return null;
  return round(collected - deliveryFee - commission);
}

export function carrierLine(order: CarrierOrder, rate: number | null | undefined, settings: FinanceSettings): CarrierLine {
  const missing: string[] = [];
  const deliveryFee = typeof rate === "number" && Number.isFinite(rate) ? round(rate) : null;
  if (deliveryFee === null) missing.push(order.governorate ? `أجرة توصيل ${order.governorate}` : "أجرة التوصيل (مفيش محافظة)");

  const recorded = typeof order.recordedFee === "number" && Number.isFinite(order.recordedFee) ? order.recordedFee : null;
  const fromSettings = codFee(order.collected, settings);
  const commission = recorded ?? fromSettings.value;
  const commissionSource: CarrierLine["commissionSource"] = recorded !== null ? "order" : fromSettings.value !== null ? "settings" : null;
  if (commission === null) missing.push("عمولة التحصيل");
  if (order.collected === null) missing.push("المحصّل");

  const netToShop = carrierNet(carrierCollected(order), deliveryFee, commission);

  const returned = isReturnState(order.status);
  const recordedCollected = typeof order.collected === "number" && Number.isFinite(order.collected) ? round(order.collected) : null;
  const collectedOnReturn = returned && recordedCollected !== null;
  return { ...order, deliveryFee, commission, commissionSource, netToShop, missing, recordedCollected, collectedOnReturn };
}

export function carrierStatement(
  orders: CarrierOrder[],
  rates: Map<string, number | null>,
  settings: FinanceSettings,
): CarrierStatement {
  const lines = orders.map((order) => carrierLine(order, order.governorate ? rates.get(order.governorate) : undefined, settings));
  const measured = lines.filter((line) => line.netToShop !== null);
  const sum = (pick: (line: CarrierLine) => number | null) =>
    round(measured.reduce((total, line) => total + (pick(line) ?? 0), 0));

  // المحافظات اللي الكشف شافها وملها سعر — قايمة شغل لصاحب الداتا، مش صفوف بتتحسب صفر.
  const without = new Set<string>();
  for (const line of lines) {
    if (line.deliveryFee === null && line.governorate) without.add(line.governorate);
  }

  return {
    lines,
    totals: {
      collected: sum((line) => line.collected),
      deliveryFee: sum((line) => line.deliveryFee),
      commission: sum((line) => line.commission),
      netToShop: sum((line) => line.netToShop),
      measured: measured.length,
      unmeasured: lines.length - measured.length,
      governoratesWithoutRate: [...without].sort(),
      collectedOnReturn: lines.filter((line) => line.collectedOnReturn).length,
      // `collectedOnReturn` أصلاً معناه «مرتجع و`recordedCollected` مش null»، فالجمع ده مايحتاجش صفر بديل.
      collectedOnReturnAmount: round(
        lines.reduce((total, line) => (line.collectedOnReturn && line.recordedCollected !== null ? total + line.recordedCollected : total), 0),
      ),
      returnedParcels: lines.filter((line) => isReturnState(line.status)).length,
      // أجرة المرتجع اللي مالهاش سعر مش صفر: بتتعدّ لوحدها، والشاشة تقول إن الرقم ناقص مش إنه صفر.
      returnedFees: round(
        lines.reduce((total, line) => (isReturnState(line.status) && line.deliveryFee !== null ? total + line.deliveryFee : total), 0),
      ),
      returnedFeesUnmeasured: lines.filter((line) => isReturnState(line.status) && line.deliveryFee === null).length,
    },
  };
}
