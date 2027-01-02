"use client";
// معرض المنتج: الصورة الكبيرة + المصغّرات، وكلهم بيتفاعلوا.
//
// قبل كده المصغّرات كانت `li` ثابتة: بتترسم وماينفعش تضغط عليها، والصورة الكبيرة مش بتتكبّر. زائر
// عايز يشوف التفاصيل مكان عنده طريقة. هنا:
// - ضغطة على مصغّرة بتغيّر الصورة الكبيرة (زر، مش صورة، و≥٤٤px).
// - سوايب أفقي على الموبايل (٣٩٠) بين الصور.
// - ضغطة على الصورة الكبيرة بتفتح lightbox، ويقفل بـEsc أو بالضغط برّه.
// - أول صورة بترسم على السيرفر (الصفحة بتوصل وفيها صورتها)، فمفيش LCP بيتأجل على حساب الجافاسكريبت.
// - `prefers-reduced-motion`: مفيش انتقالات، والتبديل فوري.
import { useEffect, useRef, useState } from "react";
import type { StoreTheme } from "../../lib/store/themes";
import { imageSrcSet } from "./product-image";

export function ProductGallery({
  images,
  alts = [],
  name,
  theme,
  src390 = null,
  src800 = null,
}: {
  images: string[];
  /** وصف كل صورة بنفس ترتيبها — الزخرفية فاضية عن قصد، والناقصة فاضية وبتتحسب في التقرير. */
  alts?: string[];
  name: string;
  theme: StoreTheme;
  /** نسختا الصورة الأولى (٣٩٠ · ٨٠٠) لو الرفع خزّنهم — بقية المعرض على الأصل. */
  src390?: string | null;
  src800?: string | null;
}) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState(false);
  const startX = useRef<number | null>(null);
  const shots = images.filter(Boolean);
  const current = shots[index] ?? null;

  useEffect(() => {
    if (!zoom) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setZoom(false);
    };
    window.addEventListener("keydown", onKey);
    // الصفحة مش بتتحرك تحت الـlightbox.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [zoom]);

  const step = (delta: number) => {
    if (shots.length < 2) return;
    setIndex((at) => (at + delta + shots.length) % shots.length);
  };

  const thumb = (url: string, at: number) => (
    <li key={url}>
      <button
        type="button"
        onClick={() => setIndex(at)}
        aria-label={`صورة ${at + 1} من ${shots.length}`}
        aria-pressed={at === index}
        style={{
          display: "block",
          width: "100%",
          minHeight: 44,
          padding: 0,
          cursor: "pointer",
          border: `2px solid ${at === index ? theme.accent : theme.line}`,
          borderRadius: theme.radius,
          overflow: "hidden",
          aspectRatio: "1 / 1",
          background: theme.card,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={alts[at] || ""} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      </button>
    </li>
  );

  return (
    <div>
      <div
        style={{ border: `1px solid ${theme.line}`, background: theme.card, borderRadius: theme.radius, overflow: "hidden", position: "relative" }}
        onPointerDown={(event) => {
          startX.current = event.clientX;
        }}
        onPointerUp={(event) => {
          const from = startX.current;
          startX.current = null;
          if (from === null) return;
          const delta = event.clientX - from;
          // ٤٠px قبل ما تتحسب سوايب: أقل من كده بتبقى ضغطة مش سحب.
          if (Math.abs(delta) > 40) step(delta < 0 ? 1 : -1);
        }}
        onTouchStart={(event) => {
          startX.current = event.touches[0]?.clientX ?? null;
        }}
      >
        <button
          type="button"
          onClick={() => current && setZoom(true)}
          aria-label={`تكبير صورة ${name}`}
          style={{ display: "block", width: "100%", padding: 0, border: 0, background: "transparent", cursor: "zoom-in", aspectRatio: "1 / 1" }}
        >
          {current ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={current}
              alt={alts[index] || name}
              // الصورة الكبيرة على صفحة المنتج بتاخد نص عرض الشاشة على الموبايل — فالنسخة ٣٩٠ هي اللي
              // بتنزل هناك، والأصل لما الشاشة تكبر.
              srcSet={index === 0 ? imageSrcSet(current, src390, src800) : undefined}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 620px"
              width={1000}
              height={1000}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          ) : (
            <span style={{ display: "grid", placeItems: "center", height: "100%", color: theme.muted, fontSize: 13 }}>مفيش صورة للمنتج ده لسه</span>
          )}
        </button>
        {shots.length > 1 ? (
          <>
            <GalleryArrow side="start" theme={theme} onClick={() => step(-1)} />
            <GalleryArrow side="end" theme={theme} onClick={() => step(1)} />
          </>
        ) : null}
      </div>

      {shots.length > 1 ? (
        // تايلز التصميمات ٤ أعمدة زي المرجع: صف واحد ثابت العرض مهما كان عدد الصور.
        <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
          {shots.map((url, at) => thumb(url, at))}
        </ul>
      ) : null}

      {zoom && current ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`صورة ${name}`}
          onClick={() => setZoom(false)}
          style={{ position: "fixed", inset: 0, zIndex: 95, background: "rgba(12,10,12,.92)", display: "grid", placeItems: "center", padding: 16, cursor: "zoom-out" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={current} alt={alts[index] || name} style={{ maxWidth: "96vw", maxHeight: "92vh", objectFit: "contain", display: "block" }} />
          <button
            type="button"
            onClick={() => setZoom(false)}
            aria-label="اقفل التكبير"
            style={{ position: "absolute", top: 12, insetInlineEnd: 12, width: 44, height: 44, borderRadius: 999, border: 0, background: "#fff", color: "#111", fontSize: 20, cursor: "pointer" }}
          >
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}

function GalleryArrow({ side, theme, onClick }: { side: "start" | "end"; theme: StoreTheme; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "start" ? "الصورة اللي قبل" : "الصورة اللي بعد"}
      style={{
        position: "absolute",
        top: "50%",
        transform: "translateY(-50%)",
        ...(side === "start" ? { insetInlineStart: 8 } : { insetInlineEnd: 8 }),
        width: 44,
        height: 44,
        borderRadius: 999,
        border: `1px solid ${theme.line}`,
        background: theme.card,
        color: theme.ink,
        fontSize: 18,
        cursor: "pointer",
      }}
    >
      {side === "start" ? "‹" : "›"}
    </button>
  );
}
