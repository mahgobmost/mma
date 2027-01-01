"use client";
// إنترو المتجر: صور المتجر بتتحرك أول ما الصفحة تفتح، وبعدها الهوم.
//
// القيود اللي الحل ده مبني عليها:
// - **مرة واحدة في الجلسة**: `sessionStorage` بمفتاح المتجر. تاني فتحة في نفس التاب مافيهاش إنترو.
// - **تخطّي بأي دوس/سكرول/مفتاح**: المستخدم مش محبوس في إنترو. أول لمسة بتقفله.
// - **`prefers-reduced-motion` = مفيش إنترو خالص**: بنفحص قبل الرسم، مش بنعمل الحركة وبعدين نلغيها.
// - **مفيش JS قبل الصور**: الصور بتتحمّل بـ`preload` من المتصفح نفسه لأنها صور المتجر اللي الهوم
//   هيعرضها بعد لحظة، فالإنترو مش بيضيف رحلة شبكة — بيعرض حاجة كانت جاية أصلًا.
import { useEffect, useState } from "react";

export function StoreIntro({
  slug,
  images,
  ms,
  accent,
  paper,
  brand,
}: {
  slug: string;
  images: string[];
  ms: number;
  accent: string;
  paper: string;
  brand: string;
}) {
  const [state, setState] = useState<"hidden" | "showing">("hidden");

  useEffect(() => {
    const key = `mma-intro-${slug}`;
    let seen = true;
    try {
      seen = sessionStorage.getItem(key) === "1";
    } catch {
      // تخزين مقفول (وضع خاص): من غير علامة، الإنترو مش هيتكرر في نفس الجلسة — بنختار مفيش إنترو.
      seen = true;
    }
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (seen || reduced || !images.length) return;
    try {
      sessionStorage.setItem(key, "1");
    } catch {
      return;
    }
    setState("showing");
    const close = () => setState("hidden");
    const timer = window.setTimeout(close, ms);
    window.addEventListener("pointerdown", close, { once: true });
    window.addEventListener("keydown", close, { once: true });
    window.addEventListener("wheel", close, { once: true, passive: true });
    window.addEventListener("touchstart", close, { once: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", close);
      window.removeEventListener("keydown", close);
      window.removeEventListener("wheel", close);
      window.removeEventListener("touchstart", close);
    };
  }, [slug, images.length, ms]);

  if (state === "hidden") return null;
  const [first, ...rest] = images;
  return (
    <div
      aria-hidden
      data-store-intro
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 90,
        background: paper,
        display: "grid",
        placeItems: "center",
        animation: `st-intro-out ${Math.max(400, Math.round(ms * 0.35))}ms ease ${Math.max(0, ms - Math.round(ms * 0.35))}ms both`,
        pointerEvents: "none",
      }}
    >
      <style>{`
        @keyframes st-intro-out{from{opacity:1}to{opacity:0;visibility:hidden}}
        @keyframes st-intro-in{from{opacity:0;transform:scale(1.06)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion: reduce){[data-store-intro]{animation:none!important}}
      `}</style>
      <div style={{ display: "grid", gap: 14, justifyItems: "center", maxWidth: "min(92vw, 560px)" }}>
        {first ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={first}
            alt=""
            style={{ width: "min(72vw, 420px)", aspectRatio: "4 / 5", objectFit: "cover", animation: "st-intro-in 700ms ease both" }}
          />
        ) : null}
        {rest.length ? (
          <div style={{ display: "flex", gap: 8 }}>
            {rest.slice(0, 2).map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt="" style={{ width: 64, height: 64, objectFit: "cover", animation: "st-intro-in 900ms ease both" }} />
            ))}
          </div>
        ) : null}
        <strong style={{ color: accent, fontSize: 18, fontWeight: 800 }}>{brand}</strong>
      </div>
    </div>
  );
}
