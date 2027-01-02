// حساب «صفقة اليوم» — دوال وبيانات بس، **من غير `"use client"`**.
//
// السبب: `app/s/[slug]/page.tsx` سيرفر كومبوننت بينادي `bestDeal(rows)` وقت الرندر. أي تصدير غير
// كومبوننت من موديول عليه `"use client"` بيبقى مرجع لكومبوننت كلاينت، والنداء عليه من السيرفر بيرمي
// «Attempted to call … from the server» — وده اللي كان بيوقّع صفحة المتجر كلها في شاشة الخطأ.
import { shownPrice } from "../../lib/store/money";
// `offer-cards` موديول عادي (مش `"use client"`)، فالدالة بتتقري منه على السيرفر بأمان.
import { discountPercent } from "./offer-cards";

export type DealProduct = {
  id: string;
  name: string;
  price: number | null;
  sale_price?: number | null;
  displayed_price?: number | null;
  currency: string | null;
  image_url: string | null;
  // النسختين الصغيرتين اللي المنتج بيتخزن بيهم. من غيرهم «صفقة اليوم» بتنزّل الأصل الكبير في
  // مربع صغير — نفس العيب اللي كان في الشريط والكروت.
  image_390_url?: string | null;
  image_800_url?: string | null;
};

/** أكبر خصم حقيقي في المتجر، أو `null` لما مفيش ولا منتج عليه خصم مسجّل. */
export function bestDeal(products: DealProduct[]): { product: DealProduct; now: number; was: number; percent: number } | null {
  let best: { product: DealProduct; now: number; was: number; percent: number } | null = null;
  for (const product of products) {
    const now = shownPrice(product);
    const was = typeof product.price === "number" && Number.isFinite(product.price) ? product.price : null;
    const percent = discountPercent(was, now);
    if (now === null || was === null || percent === null) continue;
    if (!best || percent > best.percent) best = { product, now, was, percent };
  }
  return best;
}

/** اللي فاضل لآخر لحظة للعرض: نص جاهز، أو `null` لو التاريخ مش صالح. */
export function dealCountdown(endsAt: string | null | undefined, now: Date): string | null {
  if (!endsAt) return null;
  const end = new Date(endsAt);
  const ms = end.getTime() - now.getTime();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `بينتهي خلال ${days} يوم و${hours} س`;
  if (hours > 0) return `بينتهي خلال ${hours} س ${minutes} د`;
  return `بينتهي خلال ${minutes} د`;
}
