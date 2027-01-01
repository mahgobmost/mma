"use client";
// إنترو المتجر: صور المتجر بتتحرك أول ما الصفحة تفتح، وبعدها الهوم.
//
// القيود اللي الحل ده مبني عليها:
// - **مرة واحدة في الجلسة**: `sessionStorage` بمفتاح المتجر. تاني فتحة في نفس التاب مافيهاش إنترو.
// - **تخطّي بأي دوس/سكرول/مفتاح**: المستخدم مش محبوس في إنترو. أول لمسة بتقفله.
// - **`prefers-reduced-motion` = مفيش إنترو خالص**: بنفحص قبل الرسم، مش بنعمل الحركة وبعدين نلغيها.
// - **مفيش JS قبل الصور**: الصور بتتحمّل بـ`preload` من المتصفح نفسه لأنها صور المتجر اللي الهوم
//   هيعرضها بعد لحظة، فالإنترو مش بيضيف رحلة شبكة — بيعرض حاجة كانت جاية أصلًا.
// - **إشارة للطبقة اللي بعده**: `markIntroDone` بتتنادى في كل الحالات (ختفى/اتخطّى/مش هيتعرض)، والبوب-أب
//   بيستناها. الإنترو والبوب-أب شاشتين، مش طبقتين فوق بعض.
import { useEffect, useState } from "react";
import type { IntroStyle } from "../../lib/store/intro";
import { introWillShow, markIntroDone } from "../../lib/store/intro-timing";

export function StoreIntro({
  slug,
  images,
  ms,
  accent,
  paper,
  brand,
  enabled = true,
  style = "layers",
  logo = true,
  bg = null,
  spinSeconds = 14,
  spinDirection = "right",
}: {
  slug: string;
  images: string[];
  ms: number;
  accent: string;
  paper: string;
  brand: string;
  /** المفتاح من إعدادات المتجر. المكوّن بيتحمل دايمًا — حتى وهو مقفول — عشان يعلن للبوب-أب إنه خلص. */
  enabled?: boolean;
  /** ستايل الإنترو من اللوحة: طبقة صور · كيرتن · موزاييك. */
  style?: IntroStyle;
  /** يظهر اسم المتجر في النص. */
  logo?: boolean;
  /** لون خلفية الإنترو. `null` = ورقة الثيم. */
  bg?: string | null;
  /** سرعة اللفة في ستايل الدوّار (٨–٢٠ ثانية للفة كاملة). */
  spinSeconds?: number;
  /** اتجاه اللفة. */
  spinDirection?: "right" | "left";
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
    // مش هيتعرض (مقفول/اتعرض قبل كده/حركة أقل/مفيش صور): بنعلنها فورًا عشان البوب-أب يبدأ عدّه من
    // جاهزية الصفحة. من غير السطر ده البوب-أب كان بيستنى إشارة مش جاية.
    if (!introWillShow({ enabled, seen, reducedMotion: reduced, imageCount: images.length })) {
      markIntroDone();
      return;
    }
    try {
      sessionStorage.setItem(key, "1");
    } catch {
      markIntroDone();
      return;
    }
    setState("showing");
    // الاختفاء إشارة واحدة للطبقة التانية: مش بس `setState`. البوب-أب بيسمعها ويستنى ٤٠٠ms بعدها.
    const close = () => {
      setState("hidden");
      markIntroDone();
    };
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
  }, [slug, images.length, ms, enabled]);

  if (state === "hidden") return null;
  const shell = {
    position: "fixed" as const,
    inset: 0,
    zIndex: 90,
    background: bg ?? paper,
    display: "grid",
    placeItems: "center",
    pointerEvents: "none" as const,
    overflow: "hidden",
  };
  const outro = `st-intro-out ${Math.max(400, Math.round(ms * 0.35))}ms ease ${Math.max(0, ms - Math.round(ms * 0.35))}ms both`;

  return (
    <div aria-hidden data-store-intro data-intro-style={style} style={{ ...shell, animation: outro }}>
      <style>{`
        @keyframes st-intro-out{from{opacity:1}to{opacity:0;visibility:hidden}}
        @keyframes st-intro-in{from{opacity:0;transform:scale(1.06)}to{opacity:1;transform:none}}
        @keyframes st-intro-panel-l{from{transform:none}to{transform:translateX(-101%)}}
        @keyframes st-intro-panel-r{from{transform:none}to{transform:translateX(101%)}}
        @keyframes st-intro-tile{from{opacity:0;transform:translateY(18px) scale(.96)}to{opacity:1;transform:none}}
        /* الدوّار: لفة كاملة حوالين المحور الرأسي، وتبديل الصور عند ١٢٠°/٢٤٠° (ثلث اللفة لكل صورة). */
        @keyframes st-spin{from{transform:rotateY(0deg)}to{transform:rotateY(360deg)}}
        @keyframes st-spin-swap{0%{opacity:0}4%{opacity:1}30%{opacity:1}34%{opacity:0}100%{opacity:0}}
        @keyframes st-spin-shadow{0%{opacity:.34;transform:scaleX(1)}25%{opacity:.14;transform:scaleX(.72)}50%{opacity:.34;transform:scaleX(1)}75%{opacity:.14;transform:scaleX(.72)}100%{opacity:.34;transform:scaleX(1)}}
        @media (prefers-reduced-motion: reduce){[data-store-intro]{animation:none!important}[data-store-intro] *{animation:none!important}.st-tt-img{opacity:0!important}.st-tt-img[data-first="1"]{opacity:1!important}}
      `}</style>
      {style === "curtain" ? (
        // كيرتن: ستارتين بيتفتحوا من النص ويكشفوا المتجر. الاسم في النص، على نفس لون الخلفية.
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
          <span style={{ position: "absolute", insetInline: 0, top: "50%", height: 1, background: accent, opacity: 0.25 }} />
          <div style={{ position: "absolute", inset: 0, display: "grid", gridTemplateColumns: "1fr 1fr" }}>
            <span style={{ background: bg ?? paper, borderInlineEnd: `1px solid ${accent}22`, animation: `st-intro-panel-l ${Math.round(ms * 0.45)}ms cubic-bezier(.6,0,.2,1) ${Math.max(0, ms - Math.round(ms * 0.5))}ms both` }} />
            <span style={{ background: bg ?? paper, animation: `st-intro-panel-r ${Math.round(ms * 0.45)}ms cubic-bezier(.6,0,.2,1) ${Math.max(0, ms - Math.round(ms * 0.5))}ms both` }} />
          </div>
          {logo ? (
            <strong style={{ position: "relative", color: accent, fontSize: "clamp(24px, 6vw, 44px)", fontWeight: 800, letterSpacing: "-0.02em", animation: "st-intro-in 700ms ease both" }}>
              {brand}
            </strong>
          ) : null}
        </div>
      ) : style === "mosaic" ? (
        // موزاييك: الصور بتدخل بتتابع ٦٠ms — نفس الرقم اللي طلبه صاحب النظام، مرة واحدة هنا.
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(3, minmax(0, 1fr))", width: "min(86vw, 620px)" }}>
          {images.slice(0, 6).map((src, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={`${src}-${index}`}
              src={src}
              alt=""
              style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", animation: `st-intro-tile 520ms ease ${index * 60}ms both` }}
            />
          ))}
          {logo ? (
            <strong style={{ gridColumn: "1 / -1", textAlign: "center", color: accent, fontSize: 18, fontWeight: 800, animation: `st-intro-tile 520ms ease ${Math.min(images.length, 6) * 60}ms both` }}>
              {brand}
            </strong>
          ) : null}
        </div>
      ) : style === "turntable" ? (
        // دوّار: الصورة بتلف حوالين المحور الرأسي زي فيديو منتج — CSS بس، مفيش فيديو ولا GIF.
        // ١–٣ صور بتتبدّل عند ثلث اللفة، وظل ناعم تحت الصورة بيتحرك مع اللفة.
        <div style={{ display: "grid", justifyItems: "center", gap: 16, perspective: "1000px", padding: 16 }}>
          <div
            style={{
              position: "relative",
              width: "min(62vw, 300px)",
              aspectRatio: "4 / 5",
              transformStyle: "preserve-3d",
              animation: `st-spin ${spinSeconds}s linear infinite${spinDirection === "left" ? " reverse" : ""}`,
            }}
          >
            {images.slice(0, 3).map((src, index, all) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={`${src}-${index}`}
                className="st-tt-img"
                data-first={index === 0 ? "1" : "0"}
                src={src}
                alt=""
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  borderRadius: 10,
                  opacity: index === 0 ? 1 : 0,
                  animation: all.length > 1 ? `st-spin-swap ${spinSeconds}s linear infinite` : undefined,
                  animationDelay: all.length > 1 ? `-${(index * spinSeconds) / all.length}s` : undefined,
                }}
              />
            ))}
            <span
              style={{
                position: "absolute",
                left: "8%",
                right: "8%",
                bottom: -16,
                height: 14,
                borderRadius: "50%",
                background: "radial-gradient(closest-side, rgba(0,0,0,.35), rgba(0,0,0,0))",
                animation: `st-spin-shadow ${spinSeconds}s linear infinite${spinDirection === "left" ? " reverse" : ""}`,
              }}
            />
          </div>
          {logo ? <strong style={{ color: accent, fontSize: 18, fontWeight: 800 }}>{brand}</strong> : null}
        </div>
      ) : (
        // الطبقات (الستايل اللي كان موجود): صورة كبيرة + مصغّرتين + الاسم.
        <div style={{ display: "grid", gap: 14, justifyItems: "center", maxWidth: "min(92vw, 560px)" }}>
          {images[0] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={images[0]}
              alt=""
              style={{ width: "min(72vw, 420px)", aspectRatio: "4 / 5", objectFit: "cover", animation: "st-intro-in 700ms ease both" }}
            />
          ) : null}
          {images.length > 1 ? (
            <div style={{ display: "flex", gap: 8 }}>
              {images.slice(1, 3).map((src, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={`${src}-${index}`} src={src} alt="" style={{ width: 64, height: 64, objectFit: "cover", animation: `st-intro-in 900ms ease ${index * 60}ms both` }} />
              ))}
            </div>
          ) : null}
          {logo ? <strong style={{ color: accent, fontSize: 18, fontWeight: 800 }}>{brand}</strong> : null}
        </div>
      )}
    </div>
  );
}
