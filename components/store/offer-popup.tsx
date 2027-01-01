"use client";
// بوب-أب الخصم، بأسلوب المتجر: ورقي، هادي، بلا نجوم ولا إيموجي ولا كلام متهيّج.
//
// القواعد اللي الحل مبني عليها:
// - **مايحجبش أول رسم**: بيظهر بعد `load` + المهلة اللي التاجر حددها (صفر = بعد أول رسم فورًا).
// - **مرة واحدة في الجلسة** لكل متجر (`sessionStorage`).
// - **يقفل بـEsc وبالكليك بره** وبزرار الإغلاق، وكلهم ≥44px.
// - **الكود بلون أكسنت الثيم** في مستطيل border متقطّع، وزرار «انسخ» بيتحوّل «اتنسخ ✓» لثانيتين.
// - `prefers-reduced-motion` بيوقف الحركة، والكارت بيظهر زي ما هو.
import { useEffect, useRef, useState } from "react";
import type { StoreTheme } from "../../lib/store/themes";
import type { OfferPopup } from "../../lib/store/offer-popup";
import { popupValueLabel } from "../../lib/store/offer-popup";
import { POPUP_GAP_MS, whenIntroDone } from "../../lib/store/intro-timing";

export function OfferPopupCard({
  slug,
  popup,
  theme,
  currency,
}: {
  slug: string;
  popup: OfferPopup;
  theme: StoreTheme;
  currency?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const key = `mma-offer-${slug}`;
    try {
      if (sessionStorage.getItem(key) === "1") return;
    } catch {
      return;
    }
    let timer: number | undefined;
    let stopIntro = () => {};
    const show = () => {
      try {
        sessionStorage.setItem(key, "1");
      } catch {
        // تخزين مقفول: منعرضش عرض ماينفعش يتقفل.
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
    };
  }, [slug, popup.delaySeconds]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;
  const value = popupValueLabel(popup, currency ?? "ج.م");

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
        background: "rgba(12,10,8,.4)",
        display: "grid",
        placeItems: "center",
        padding: 16,
        animation: "st-offer-in 240ms ease both",
      }}
    >
      <style>{`
        @keyframes st-offer-in{from{opacity:0}to{opacity:1}}
        @keyframes st-offer-card{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion: reduce){
          [data-offer-popup],[data-offer-card]{animation:none!important}
        }
      `}</style>
      <div
        ref={cardRef}
        data-offer-card
        style={{
          width: "min(92vw, 420px)",
          background: theme.card || theme.paper,
          color: theme.ink,
          borderRadius: 20,
          boxShadow: "0 24px 60px -20px rgba(20,19,15,.35)",
          padding: 24,
          display: "grid",
          gap: 14,
          animation: "st-offer-card 240ms ease both",
        }}
      >
        <div style={{ display: "flex", alignItems: "start", gap: 12 }}>
          <div style={{ display: "grid", gap: 6, flex: 1 }}>
            <strong style={{ fontFamily: theme.fontDisplay, fontSize: 22, fontWeight: 700, lineHeight: 1.25 }}>
              {popup.title ?? value ?? "عرض على أول طلب"}
            </strong>
            {popup.line ? <span style={{ fontFamily: theme.font, fontSize: 14, lineHeight: 1.7, color: theme.muted }}>{popup.line}</span> : null}
            {popup.title && value ? <span style={{ fontFamily: theme.font, fontSize: 14, color: theme.muted }}>{value}</span> : null}
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="إغلاق"
            style={{ minWidth: 44, minHeight: 44, border: 0, background: "transparent", color: theme.muted, fontSize: 20, cursor: "pointer" }}
          >
            ×
          </button>
        </div>

        {popup.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={popup.image} alt="" style={{ width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 12 }} />
        ) : null}

        <div style={{ display: "flex", gap: 10, alignItems: "stretch", flexWrap: "wrap" }}>
          <span
            data-offer-code
            style={{
              flex: 1,
              minWidth: 0,
              border: `1px dashed ${theme.line}`,
              borderRadius: 10,
              padding: "10px 12px",
              fontFamily: theme.fontDisplay,
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: 1,
              color: theme.accent,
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
              background: theme.accent,
              color: theme.accentInk,
              fontFamily: theme.font,
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {copied ? "اتنسخ ✓" : "انسخ"}
          </button>
        </div>
      </div>
    </div>
  );
}
