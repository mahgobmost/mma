// حسابات عدّاد القطع — دوال بس، **من غير `"use client"`**.
//
// السبب زي `deal-of-day-data`: صفحة المنتج سيرفر كومبوننت بتنادي `cutoffHourFrom` وقت الرندر،
// والدالة اللي في موديول `"use client"` بتبقى مرجع كلاينت — النداء عليه من السيرفر بيرمي.
/** الساعة اللي بعدها الطلب بيطلع بكره — بتتقري من الإعدادات، والافتراضي ٦ المسا لو الرقم مش صالح. */
export function cutoffHourFrom(raw: unknown): number | null {
  // فاضي = مفيش ساعة قطع. من غير السطر ده `Number(null)` بيرجّع صفر، والصفر ساعة قطع حقيقية (نص الليل)
  // — يعني متجر مالهوش إعداد كان هيطلعله عدّاد بوقت مخترع.
  if (raw === null || raw === undefined || raw === "") return null;
  const hour = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(hour)) return null;
  const rounded = Math.round(hour);
  if (rounded < 0 || rounded > 23) return null;
  return rounded;
}

/** اللي فاضل من وقت القطع، بالدقايق. سالب = القطع عدّى. */
export function minutesUntilCutoff(now: Date, hour: number): number {
  const end = new Date(now);
  end.setHours(hour, 0, 0, 0);
  return Math.round((end.getTime() - now.getTime()) / 60000);
}

/** «٥ س ٢٠ د» — بالساعة والدقيقة، وبالدقايق لو أقل من ساعة. */
export function countdownLabel(minutes: number): string {
  if (minutes <= 0) return "الطلب النهارده قفل — بيطلع بكره";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `اطلب خلال ${rest} د`;
  return rest === 0 ? `اطلب خلال ${hours} س` : `اطلب خلال ${hours} س ${rest} د`;
}
