// حد لمحاولات تتبع الأوردر.
//
// `track_order` بتسأل سؤال حساس: «الأوردر رقم كذا والموبايل كذا — فيه؟». السؤال ده بيسمح بتجريب أرقام
// لحد ما واحد يطابق، ومحدش كان بيعدّ المحاولات. الحد هنا بالـIP، والعدّ في القاعدة مش في الذاكرة:
// عدّاد في الذاكرة بيبدأ من الصفر مع كل instance في الـWorker، فمحدش بيعدّ حاجة.
//
// الرقم عالي عن قصد: العميل اللي بيتابع أوردره بيفتح الصفحة كام مرة في اليوم، واللي بيجرّب أرقام
// بيعملها بالعشرات في الدقيقة.
// ٢٠ في الساعة: العدّاد كان بيعدّ المحاولات المرفوضة بس، فالحد عمليًا مكانش موجود (٢١ نداء متتالي كلهم
// ٢٠٠ على الحي). الرقم اتظبط على ٢٠ زي ما اتطلب، والمحاولة الناجحة بقت بتتسجل كمان.
export const TRACK_LIMIT_PER_HOUR = 20;
export const TRACK_WINDOW_MS = 60 * 60 * 1000;

export type TrackVerdict =
  | { allowed: true }
  | { allowed: false; code: "too_many_lookups"; message: string };

/**
 * `count` هو عدد المحاولات في النافذة، و`counted: false` معناها إننا مش قادرين نعدّ (قراية فشلت).
 *
 * قراية فشلت مش «صفر محاولات»: لو العدّاد مش شغال، الحد مش موجود — واللي بيعتمد على عدّاد أعمى بيقول
 * إنه بيحمي وهو مش بيحمي.
 */
export function trackVerdict(input: { count: number | null; counted: boolean }): TrackVerdict {
  if (!input.counted) return { allowed: true };
  if ((input.count ?? 0) < TRACK_LIMIT_PER_HOUR) return { allowed: true };
  return {
    allowed: false,
    code: "too_many_lookups",
    message: "جرّبت تدوّر على أوردرات كتير في وقت قصير — استنى شوية وجرّب تاني، أو كلّم المتجر.",
  };
}
