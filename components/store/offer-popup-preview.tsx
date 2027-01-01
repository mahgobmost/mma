"use client";
// معاينة حية لبوب-أب الخصم جوه لوحة التخصيص: نفس الشكل اللي العميل هيشوفه، بالستايل والموضع
// والحركة اللي التاجر لسه مختارهم — قبل الحفظ.
//
// المعاينة بتقرا من **نفس** التعريف اللي المتجر بيقرا منه (`storePopup` + `popupFrame`)، فمفيش شكل
// تاني بيتصان هنا: لو الستايل اتغيّر في المتجر، المعاينة بتتغيّر معاه.
import type { StoreTheme } from "../../lib/store/themes";
import type { OfferPopup } from "../../lib/store/offer-popup";
import { popupButtonColor, popupButtonLabel, popupFrame, popupHasOffer, popupPlace, popupValueLabel } from "../../lib/store/offer-popup";

export function OfferPopupPreview({
  popup,
  theme,
  currency = "ج.م",
}: {
  popup: OfferPopup;
  theme: StoreTheme;
  currency?: string;
}) {
  const place = popupPlace(popup);
  const frame = popupFrame(place, popup.style);
  const fullscreen = popup.style === "fullscreen";
  const value = popupValueLabel(popup, currency);

  if (!popupHasOffer(popup)) {
    return (
      <div style={{ border: `1px dashed ${theme.line}`, borderRadius: 12, padding: 14, fontFamily: theme.font, fontSize: 13, color: theme.muted }}>
        اكتب كود الخصم الأول — بلا كود مفيش بوب-أب يظهر للعميل.
      </div>
    );
  }

  return (
    <div>
      <div style={{ fontFamily: theme.font, fontSize: 12, color: theme.muted, marginBottom: 6 }}>معاينة قبل الحفظ</div>
      <div
        data-offer-preview
        style={{
          position: "relative",
          height: 260,
          borderRadius: 12,
          overflow: "hidden",
          background: theme.paper,
          display: "grid",
          ...(frame.wrap as React.CSSProperties),
        }}
      >
        <div
          data-offer-preview-card
          style={{
            ...(frame.card as React.CSSProperties),
            background: theme.card || theme.paper,
            color: theme.ink,
            borderRadius: fullscreen ? 0 : 16,
            boxShadow: "0 14px 34px -18px rgba(20,19,15,.35)",
            padding: fullscreen ? 0 : 16,
            display: "grid",
            gap: 10,
            alignContent: popup.style === "bar" ? "center" : "start",
            maxHeight: "100%",
            overflow: "hidden",
          }}
        >
          {fullscreen && popup.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={popup.image} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
          ) : null}
          <div
            style={
              fullscreen
                ? { position: "relative", zIndex: 1, display: "grid", gap: 10, padding: 16, background: "rgba(12,10,8,.55)", color: theme.paper, height: "100%", alignContent: "end" }
                : { display: "grid", gap: 10 }
            }
          >
            <strong style={{ fontFamily: theme.fontDisplay, fontSize: popup.style === "corner" ? 15 : 18, fontWeight: 700, lineHeight: 1.3 }}>
              {popup.title ?? value ?? "عرض على أول طلب"}
            </strong>
            {popup.line ? <span style={{ fontFamily: theme.font, fontSize: 12, lineHeight: 1.7, color: fullscreen ? "inherit" : theme.muted }}>{popup.line}</span> : null}
            {popup.title && value ? <span style={{ fontFamily: theme.font, fontSize: 12, color: fullscreen ? "inherit" : theme.muted }}>{value}</span> : null}
            {!fullscreen && popup.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={popup.image} alt="" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 10 }} />
            ) : null}
            <div style={{ display: "flex", gap: 8, alignItems: "stretch", flexWrap: "wrap" }}>
              <span
                style={{
                  flex: 1,
                  minWidth: 0,
                  border: `1px dashed ${fullscreen ? theme.paper : theme.line}`,
                  borderRadius: 8,
                  padding: "8px 10px",
                  fontFamily: theme.fontDisplay,
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: 1,
                  color: fullscreen ? theme.paper : theme.accent,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {popup.code}
              </span>
              <span
                style={{
                  minHeight: 34,
                  display: "inline-flex",
                  alignItems: "center",
                  padding: "0 12px",
                  borderRadius: 8,
                  background: popupButtonColor(popup, theme.accent),
                  color: theme.accentInk,
                  fontFamily: theme.font,
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {popupButtonLabel(popup)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
