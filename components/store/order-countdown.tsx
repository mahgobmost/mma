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
import { countdownLabel, minutesUntilCutoff } from "./order-countdown-data";
export { cutoffHourFrom, minutesUntilCutoff, countdownLabel } from "./order-countdown-data";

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
