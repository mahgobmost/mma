"use client";
// عدّاد «اطلب خلال…»: وقت حقيقي لآخر لحظة النهارده اللي الطلب فيها بيتشحن نفس اليوم.
//
// القاعدة اللي بيمشي عليها: **مفيش وقت مخترع**. العدّاد بيعدّ لساعة القطع اللي التاجر كتبها في إعداداته
// (`options.cutoffHour`). متجر مالهاش ساعة قطع مسجّلة مابيعرضش عدّاد خالص — «اطلب خلال ١٧ ثانية» بتتجدّد
// من غير سبب بتخلّي العميل يستعجل على وعد المتجر مش ملزم بيه، وده أرخص من إننا نخترع وعد.
//
// التوقيت بتوقيت القاهرة لأنه سوق المتجر: عميل في مكان تاني بيشوف نفس اللحظة اللي المتجر بيسيبها.
import { useEffect, useState } from "react";
import type { StoreTheme } from "../../lib/store/themes";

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

export function OrderCountdown({ theme, cutoffHour }: { theme: StoreTheme; cutoffHour: number | null }) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    if (cutoffHour === null) return;
    const tick = () => setLabel(countdownLabel(minutesUntilCutoff(new Date(), cutoffHour)));
    tick();
    // كل دقيقة: العدّاد بيقيس بالدقايق، فالتحديث كل ثانية حركة بلا معلومة.
    const timer = window.setInterval(tick, 60_000);
    return () => window.clearInterval(timer);
  }, [cutoffHour]);
  if (cutoffHour === null || label === null) return null;
  return (
    <p
      data-order-countdown
      role="status"
      style={{ margin: "10px 0 0", fontSize: 13, fontWeight: 700, color: theme.ink, display: "flex", alignItems: "center", gap: 6 }}
    >
      <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 999, background: theme.accent, display: "inline-block" }} />
      {label}
    </p>
  );
}
