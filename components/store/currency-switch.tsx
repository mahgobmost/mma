"use client";
// تبديل العملة في هيدر المتجر.
//
// الأسعار بتتحوّل بسعر صرف ثابت كتبه التاجر، والاختيار بيتحفظ في كوكي وبيتعمل refresh — الصفحة
// بتترسم في السيرفر بالرقم الجديد من أول مرة. التبديل في المتصفح بس (تغيير النص بعد الرسم) بيعمل
// وميض «٥٠٠ ج.م» بتتحوّل «١٠ $» قدام العميل، وده بالظبط اللي بيتفادى هنا.
//
// الاختيار عرض بس: الأوردر بيتسجل بالجنيه، والسيرفر بيسعّره من صف المنتج — الرقم اللي الزائر شايفه
// مش داخل في أي حساب فلوس.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { VISITOR_CURRENCY_COOKIE, type Money } from "../../lib/store/currency";
import type { StoreTheme } from "../../lib/store/themes";

/** سنة كاملة: الاختيار يفضل مع الزائر لما يرجع، مش يتصفّر مع كل زيارة. */
const COOKIE_AGE = 60 * 60 * 24 * 365;

/**
 * زرار التبديل، أو لا حاجة.
 *
 * الفصل مقصود: `useRouter` بيتنادى جوه المكوّن الداخلي بس، فصفحة بتترسم بره الراوتر (تست، أو متجر
 * بعملة واحدة) مابتلمسش الهوك أصلًا. المتجر اللي مالوش غير عملة واحدة مابيشوفش زرار.
 */
export function CurrencySwitch(props: { choices: Money[]; current: string; theme: StoreTheme }) {
  if (props.choices.length < 2) return null;
  return <CurrencySelect {...props} />;
}

function CurrencySelect({ choices, current, theme }: { choices: Money[]; current: string; theme: StoreTheme }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  // الصفحة الجديدة وصلت (الـrefresh خلص) — الزرار يرجع شغال.
  useEffect(() => {
    setBusy(false);
  }, [current]);
  return (
    <label className="st-currency" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>
      <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" }}>العملة</span>
      <select
        value={current}
        aria-label="العملة"
        aria-busy={busy}
        data-store-currency
        onChange={(event) => {
          const code = event.target.value;
          // path=/ عشان الاختيار يشتغل في كل صفحات المتجر، وsamesite=lax عشان يفضل مع التنقل العادي.
          document.cookie = `${VISITOR_CURRENCY_COOKIE}=${code}; path=/; max-age=${COOKIE_AGE}; samesite=lax`;
          setBusy(true);
          router.refresh();
        }}
        style={{
          fontFamily: theme.font,
          fontSize: 12,
          fontWeight: 700,
          color: theme.ink,
          background: "transparent",
          border: `1px solid ${theme.line}`,
          borderRadius: 8,
          padding: "6px 8px",
          minHeight: 32,
          cursor: busy ? "progress" : "pointer",
          opacity: busy ? 0.6 : 1,
        }}
      >
        {choices.map((choice) => (
          <option key={choice.code} value={choice.code}>
            {choice.code}
          </option>
        ))}
      </select>
    </label>
  );
}
