"use client";
// كارت السعر الغامق: الرقم اللي العميل بيدفع، والسعر القديم مشطوب، وشارة الخصم.
//
// المرجع بيحط السعر في كارت غامق فوق الزرارين، والرقم بيبقى أول حاجة العين بتقع عليها بعد اسم المنتج.
// عندنا كان سطر نص عادي جنب الاسم.
//
// القاعدة: **مفيش رقم مخترع**. النسبة بتتحسب من سعرين مسجّلين عند التاجر (`price` و`displayed_price`)،
// ولو مفيش سعر قديم مفيش شارة خصم — كارت بسعر واحد وخلاص.
//
// والكارت بيمشي مع الخيار: منتج في مقاسات سعره «من X»، ولما العميل يختار مقاس الكارت بيقول سعره هو —
// نفس الرقم اللي هيتحسب، مش رقم الصفحة اللي بيتغيّر بعدين في السلة.
import { useEffect, useState } from "react";
import type { StoreTheme } from "../../lib/store/themes";
import { egp } from "../../lib/store/money";
import type { Money } from "../../lib/store/currency";
import { VARIANT_EVENT } from "./sticky-buy";
import { discountPercent } from "./offer-cards";

export function PriceCard({
  price,
  wasPrice,
  currency,
  percent,
  theme,
  note = null,
}: {
  /** سعر المنتج، أو أرخص خيار لما المنتج بيتباع في خيارات. */
  price: number | null;
  wasPrice: number | null;
  /** عملة العرض: كود، أو كود + سعر صرف لما الزائر يبدّل — نفس اللي `egp` بياخده. */
  currency: string | Money;
  /** نسبة الخصم المحسوبة من الرقمين. `null` = مفيش خصم مسجّل، فمفيش شارة. */
  percent: number | null;
  theme: StoreTheme;
  /** سطر صغير تحت السعر (شحن، أو «السعر شامل الضريبة») — من بيانات المتجر. */
  note?: string | null;
}) {
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => {
    const onPick = (event: Event) => {
      const detail = (event as CustomEvent<{ price: number | null }>).detail;
      setChosen(typeof detail?.price === "number" ? detail.price : null);
    };
    window.addEventListener(VARIANT_EVENT, onPick);
    return () => window.removeEventListener(VARIANT_EVENT, onPick);
  }, []);
  const now = chosen ?? price;
  const hasPrice = typeof now === "number" && Number.isFinite(now) && now > 0;
  const off = discountPercent(wasPrice, hasPrice ? now : null) ?? percent;
  return (
    <div
      data-price-card
      style={{ marginTop: 14, borderRadius: 16, padding: "14px 16px", background: theme.ink, color: theme.paper, display: "grid", gap: 4 }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <strong className="st-num" style={{ fontSize: "clamp(24px, 4vw, 30px)", fontWeight: 800, lineHeight: 1.2 }}>
          {hasPrice ? egp(now as number, currency) : "السعر على الصفحة"}
        </strong>
        {hasPrice && typeof wasPrice === "number" && wasPrice > (now as number) ? (
          <span className="st-num" style={{ fontSize: 15, fontWeight: 400, textDecoration: "line-through", opacity: 0.72 }}>
            {egp(wasPrice, currency)}
          </span>
        ) : null}
        {off !== null && hasPrice ? (
          <span
            data-price-off
            style={{ background: theme.accent, color: theme.accentInk, fontSize: 12, fontWeight: 800, padding: "3px 9px", borderRadius: 999, lineHeight: 1.6 }}
          >
            {`وفّر ${off}٪`}
          </span>
        ) : null}
      </div>
      {note ? <span style={{ fontSize: 12.5, lineHeight: 1.6, opacity: 0.8 }}>{note}</span> : null}
    </div>
  );
}
