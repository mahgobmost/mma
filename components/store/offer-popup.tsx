"use client";
// بوب-أب الخصم، بأسلوب المتجر: ورقي، هادي، بلا نجوم ولا إيموجي ولا كلام متهيّج.
//
// القواعد اللي الحل مبني عليها:
// - **مايحجبش أول رسم**: بيظهر بعد `load` + بعد ما الإنترو يخلص + المهلة اللي التاجر حددها.
// - **خمسة ستايلات** (`POPUP_STYLES`): كارت في النص · شريط سفلي · درج جانبي · ملء الشاشة بصورة ·
//   كارت صغير في الركن. كل واحد بياخد ألوان وخطوط الثيم — مفيش لون مخترع غير لون الزرار لو التاجر كتبه.
// - **يقفل بـEsc وبالكليك بره** وبزرار الإغلاق، وكلهم ≥44px.
// - **التكرار** من `popupDue`: مرة في الجلسة، أو كل X ساعة.
// - **الإغلاق التلقائي** بعد X ثانية لو التاجر طلبه.
// - `prefers-reduced-motion` بيوقف الحركة، والكارت بيظهر زي ما هو.
import { useEffect, useRef, useState } from "react";
import type { StoreTheme } from "../../lib/store/themes";
import type { OfferPopup, PopupPage, PopupPlace } from "../../lib/store/offer-popup";
import { popupButtonColor, popupButtonLabel, popupDue, popupFrame, popupPlace, popupValueLabel } from "../../lib/store/offer-popup";
import { moneyCode, type Money } from "../../lib/store/currency";
import { POPUP_GAP_MS, whenIntroDone } from "../../lib/store/intro-timing";

export function OfferPopupCard({
  slug,
  popup,
  theme,
  currency,
  page = "home",
}: {
  slug: string;
  popup: OfferPopup;
  theme: StoreTheme;
  currency?: string | Money | null;
  /** الصفحة اللي العرض بيتعرض عليها — `popup.pages` بيقرر. */
  page?: Exclude<PopupPage, "all">;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sessionKey = `mma-offer-${slug}`;
    const seenKey = `mma-offer-seen-${slug}`;
    const readNumber = (key: string): number | null => {
      try {
        const raw = localStorage.getItem(key);
        const parsed = raw === null ? NaN : Number(raw);
        return Number.isFinite(parsed) ? parsed : null;
      } catch {
        return null;
      }
    };
    let seenThisSession = false;
    let lastSeenAt: number | null = null;
    try {
      seenThisSession = sessionStorage.getItem(sessionKey) === "1";
      lastSeenAt = popup.repeatHours > 0 ? readNumber(seenKey) : null;
    } catch {
      // تخزين مقفول: منعرضش عرض ماينفعش يتقفل.
      return;
    }
    // القرار كله من دالة واحدة: الكود، الصفحة، التكرار.
    if (!popupDue({ popup, page, seenThisSession, lastSeenAt, now: Date.now() })) return;

    let timer: number | undefined;
    let autoClose: number | undefined;
    let stopIntro = () => {};
    const show = () => {
      try {
        sessionStorage.setItem(sessionKey, "1");
        if (popup.repeatHours > 0) localStorage.setItem(seenKey, String(Date.now()));
      } catch {
        return;
      }
      setOpen(true);
    };
    // الطبقتين مش بيتلاقوا: البوب-أب بيستنى (١) الصفحة تجهز و(٢) الإنترو يختفي، وبعدين ٤٠٠ms على الأقل.
    // المدة اللي التاجر كتبها بتحترم كأرضية أكبر مش بديل عن الـ٤٠٠.
    const wait = Math.max(POPUP_GAP_MS, Math.round(popup.delaySeconds * 1000));
    let ready = document.readyState === "complete";
    let introDone = false;
    const schedule = () => {
      if (!ready || !introDone) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(show, wait);
    };
    const onReady = () => {
      ready = true;
      schedule();
    };
    if (ready) schedule();
    else window.addEventListener("load", onReady, { once: true });
    // لو الإنترو اتعرض وخلص قبل ما الكومبوننت يسمع، `whenIntroDone` بينده فورًا بالوقت المسجّل.
    stopIntro = whenIntroDone(() => {
      introDone = true;
      schedule();
    });
    return () => {
      window.removeEventListener("load", onReady);
      stopIntro();
      if (timer) window.clearTimeout(timer);
      if (autoClose) window.clearTimeout(autoClose);
    };
  }, [slug, popup, page]);

  // الإغلاق التلقائي: بعد ما يفتح، وبس.
  useEffect(() => {
    if (!open || popup.autoCloseSeconds <= 0) return;
    const timer = window.setTimeout(() => setOpen(false), popup.autoCloseSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [open, popup.autoCloseSeconds]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const value = popupValueLabel(popup, moneyCode(currency ?? "ج.م"));
  const place = popupPlace(popup);
  const frame = popupFrame(place, popup.style) as { wrap: React.CSSProperties; card: React.CSSProperties };
  const motion = popup.motion === "slide" ? "st-offer-slide" : popup.motion === "scale" ? "st-offer-scale" : "st-offer-fade";
  const fullscreen = popup.style === "fullscreen";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(popup.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // الحافظة مقفولة: الكود مكتوب على الشاشة، والعميل يقدر يحدده بنفسه.
    }
  };

  return (
    <div
      data-offer-popup
      data-offer-style={popup.style}
      role="dialog"
      aria-modal="true"
      aria-label={popup.title ?? "عرض"}
      onMouseDown={(event) => {
        if (cardRef.current && !cardRef.current.contains(event.target as Node)) setOpen(false);
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 95,
        background: fullscreen ? "rgba(12,10,8,.72)" : "rgba(12,10,8,.4)",
        display: "grid",
        ...frame.wrap,
        animation: `${motion} ${popup.motionMs}ms ease both`,
      }}
    >
      <style>{`
        @keyframes st-offer-fade{from{opacity:0}to{opacity:1}}
        @keyframes st-offer-slide{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
        @keyframes st-offer-scale{from{opacity:0;transform:scale(.94)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion: reduce){
          [data-offer-popup],[data-offer-card]{animation:none!important}
        }
      `}</style>
      <div
        ref={cardRef}
        data-offer-card
        style={{
          ...frame.card,
          ...(fullscreen ? { width: "100%", height: "100%", borderRadius: 0, padding: 0, overflow: "hidden", position: "relative" as const } : {}),
          background: theme.card || theme.paper,
          color: theme.ink,
          borderRadius: fullscreen ? 0 : 20,
          boxShadow: fullscreen ? "none" : "0 24px 60px -20px rgba(20,19,15,.35)",
          padding: fullscreen ? 0 : 24,
          display: "grid",
          gap: 14,
          animation: `${motion} ${popup.motionMs}ms ease both`,
          alignContent: popup.style === "bar" ? "center" : "start",
        }}
      >
        {fullscreen && popup.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={popup.image} alt="" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }} />
        ) : null}
        <div
          style={
            fullscreen
              ? { position: "relative", zIndex: 1, display: "grid", gap: 14, padding: 24, background: "rgba(12,10,8,.55)", color: theme.paper, height: "100%", alignContent: "end" }
              : { display: "grid", gap: 14 }
          }
        >
          <div style={{ display: "flex", alignItems: "start", gap: 12 }}>
            <div style={{ display: "grid", gap: 6, flex: 1 }}>
              <strong style={{ fontFamily: theme.fontDisplay, fontSize: popup.style === "corner" ? 18 : 22, fontWeight: 700, lineHeight: 1.25 }}>
                {popup.title ?? value ?? "عرض على أول طلب"}
              </strong>
              {popup.line ? <span style={{ fontFamily: theme.font, fontSize: 14, lineHeight: 1.7, color: fullscreen ? "inherit" : theme.muted }}>{popup.line}</span> : null}
              {popup.title && value ? <span style={{ fontFamily: theme.font, fontSize: 14, color: fullscreen ? "inherit" : theme.muted }}>{value}</span> : null}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="إغلاق"
              style={{ minWidth: 44, minHeight: 44, border: 0, background: "transparent", color: fullscreen ? theme.paper : theme.muted, fontSize: 20, cursor: "pointer" }}
            >
              ×
            </button>
          </div>

          {!fullscreen && popup.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={popup.image} alt="" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 12 }} />
          ) : null}

          <div style={{ display: "flex", gap: 10, alignItems: "stretch", flexWrap: "wrap" }}>
            <span
              data-offer-code
              style={{
                flex: 1,
                minWidth: 0,
                border: `1px dashed ${fullscreen ? theme.paper : theme.line}`,
                borderRadius: 10,
                padding: "10px 12px",
                fontFamily: theme.fontDisplay,
                fontSize: 16,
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
            <button
              type="button"
              onClick={() => void copy()}
              style={{
                minHeight: 44,
                minWidth: 96,
                border: 0,
                borderRadius: 10,
                background: popupButtonColor(popup, theme.accent),
                color: theme.accentInk,
                fontFamily: theme.font,
                fontSize: 14,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {copied ? "اتنسخ ✓" : popupButtonLabel(popup)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
