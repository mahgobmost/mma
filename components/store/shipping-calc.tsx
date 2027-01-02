"use client";
// حاسبة الشحن: العميل بيختار محافظته ويشوف سعر الشحن قبل ما يكتب أي بيانات.
//
// بتقرا نفس جدول الأسعار اللي الفورم بيقرا منه (`rates` من إعدادات المتجر). محافظة من غير سعر مسجّل
// بتقول كده بالحرف — مش صفر، ومش «الشحن مجاني»: الفورم بيرفض المحافظة اللي ملهاش سعر، والحاسبة اللي
// تقول رقم غير اللي هيتحسب بتخلّي العميل يتفاجئ في الآخر.
import { useState } from "react";
import type { StoreTheme } from "../../lib/store/themes";
import { egp } from "../../lib/store/money";
import type { Money } from "../../lib/store/currency";

export function ShippingCalc({
  theme,
  governorates,
  rates,
  currency,
}: {
  theme: StoreTheme;
  governorates: string[];
  rates: Record<string, number>;
  /** عملة العرض: كود، أو كود + سعر صرف لما الزائر يبدّل — نفس اللي `egp` بياخده. */
  currency: string | Money;
}) {
  const [place, setPlace] = useState("");
  const quoted = place ? rates[place] : undefined;
  const known = typeof quoted === "number" && Number.isFinite(quoted) && quoted >= 0;
  return (
    <div data-shipping-calc style={{ border: `1px solid ${theme.line}`, borderRadius: 12, padding: 12, display: "grid", gap: 8, background: theme.card }}>
      <label style={{ display: "grid", gap: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: theme.muted }}>الشحن لمحافظتك بكام؟</span>
        <select
          value={place}
          onChange={(event) => setPlace(event.target.value)}
          data-shipping-place
          style={{ minHeight: 44, borderRadius: 8, border: `1px solid ${theme.line}`, background: theme.paper, color: theme.ink, padding: "0 10px", fontFamily: theme.font, fontSize: 14 }}
        >
          <option value="">اختار المحافظة</option>
          {governorates.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
      </label>
      {place ? (
        <p role="status" data-shipping-quote style={{ margin: 0, fontSize: 14, fontWeight: 700, color: theme.ink }}>
          {known ? `الشحن لمحافظة ${place}: ${egp(quoted as number, currency)}` : `مفيش سعر شحن مسجّل لمحافظة ${place} لسه — كلّمنا ونتفق عليه.`}
        </p>
      ) : null}
    </div>
  );
}
