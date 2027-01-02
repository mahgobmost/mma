// أربع أسئلة تحت الزرار، زي المرجع: تفاصيل · الشحن والاسترجاع · المواصفات · أسئلة.
//
// كل واحدة بتتقري من داتا المتجر: كلام التاجر عن المنتج، جدول الشحن، نافذة الاسترجاع، والمواصفات
// المسجّلة. قسم ملهوش محتوى مابيتفتحش — أكورديون فاضي بيقول للعميل إن الصفحة ناقصة.
//
// والأكورديون `<details>` مش مكوّن بحالة: بيفتح من غير JavaScript، وبيشتغل مع لوحة المفاتيح والقارئ،
// وبيفضل مقفول على السيرفر فالصفحة مش بتطول.
import type { ReactNode } from "react";
import type { StoreTheme } from "../../lib/store/themes";
import type { Faq } from "../../lib/store/sections";

function Row({ theme, title, open = false, children }: { theme: StoreTheme; title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} style={{ borderTop: `1px solid ${theme.line}`, padding: "14px 0" }} data-pdp-accordion>
      <summary
        style={{ cursor: "pointer", fontSize: 16, fontWeight: 800, lineHeight: 1.5, listStyle: "none", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 44 }}
      >
        {title}
        <span aria-hidden="true" style={{ color: theme.muted, fontSize: 18, lineHeight: 1 }}>+</span>
      </summary>
      <div style={{ marginTop: 10, display: "grid", gap: 8, fontSize: 14, lineHeight: 1.8, color: theme.muted }}>{children}</div>
    </details>
  );
}

export type SpecRow = { label: string; value: string };

export function ProductDetails({
  theme,
  description,
  shippingLines,
  specs,
  faqs,
}: {
  theme: StoreTheme;
  /** كلام التاجر عن المنتج، مقسوم بفاصل سطرين. */
  description: string[];
  /** سطور الشحن والاسترجاع، جاهزة من أرقام المتجر. */
  shippingLines: ReactNode[];
  specs: SpecRow[];
  faqs: Faq[];
}) {
  const hasDescription = description.length > 0;
  const hasShipping = shippingLines.length > 0;
  const hasSpecs = specs.length > 0;
  const hasFaqs = faqs.length > 0;
  if (!hasDescription && !hasShipping && !hasSpecs && !hasFaqs) return null;
  return (
    <div data-product-accordions style={{ marginTop: 26 }}>
      {/* المتصفح بيرسم مثلثه الخاص جانب علامتنا، والعلامة كانت بتفضل «+» والأكورديون مفتوح.
          الاتنين بيتصلحوا في CSS، من غير حالة في JavaScript. */}
      <style>{`
        [data-pdp-accordion]>summary::-webkit-details-marker{display:none}
        [data-pdp-accordion]>summary>span[aria-hidden]{transition:transform .18s ease}
        [data-pdp-accordion][open]>summary>span[aria-hidden]{transform:rotate(45deg)}
        @media (prefers-reduced-motion: reduce){[data-pdp-accordion]>summary>span[aria-hidden]{transition:none}}
      `}</style>
      {hasDescription ? (
        <Row theme={theme} title="تفاصيل المنتج" open>
          {description.map((block, index) => (
            <p key={index} style={{ margin: 0, whiteSpace: "pre-line" }}>{block}</p>
          ))}
        </Row>
      ) : null}
      {hasShipping ? (
        <Row theme={theme} title="الشحن والاسترجاع">
          {shippingLines.map((line, index) => (
            <p key={index} style={{ margin: 0 }}>{line}</p>
          ))}
        </Row>
      ) : null}
      {hasSpecs ? (
        <Row theme={theme} title="المواصفات">
          <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 18px", fontSize: 13 }}>
            {specs.slice(0, 10).map((spec) => (
              <div key={spec.label} style={{ display: "flex", justifyContent: "space-between", gap: 10, borderBottom: `1px solid ${theme.line}`, paddingBottom: 6 }}>
                <dt style={{ color: theme.muted }}>{spec.label}</dt>
                <dd style={{ margin: 0, fontWeight: 700, color: theme.ink }}>{spec.value}</dd>
              </div>
            ))}
          </dl>
        </Row>
      ) : null}
      {hasFaqs ? (
        <Row theme={theme} title="أسئلة">
          {faqs.map((faq) => (
            <div key={faq.q} style={{ display: "grid", gap: 4 }}>
              <strong style={{ color: theme.ink, fontSize: 14, fontWeight: 700 }}>{faq.q}</strong>
              <span>{faq.a}</span>
            </div>
          ))}
        </Row>
      ) : null}
    </div>
  );
}
