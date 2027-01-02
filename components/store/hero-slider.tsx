"use client";
// The shop's opening screen, when the merchant has more than one thing to say.
//
// Two or three banners, changed every seven seconds, with dots underneath. The movement is CSS —
// a transform on one track — and there is no carousel library: the page a shopper lands on first is
// the one that can least afford another 40KB of JavaScript.
//
// A shopper who asked their system for less motion gets no motion: the banners change only when a dot
// is pressed. That is a preference, not a fallback, so it is read before the first paint.
import { useEffect, useRef, useState } from "react";
import type { StoreTheme } from "../../lib/store/themes";
import type { Banner } from "../../lib/store/banners";
import { altFor } from "../../lib/store/image-alt";

export const SLIDE_MS = 7000;

type Props = { banners: Banner[]; theme: StoreTheme; brand: string };

export function HeroSlider({ banners, theme, brand }: Props) {
  const [index, setIndex] = useState(0);
  const [still, setStill] = useState(false);
  const count = banners.length;
  const track = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setStill(query.matches);
    const onChange = (event: MediaQueryListEvent) => setStill(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (still || count < 2) return;
    const timer = setInterval(() => setIndex((current) => (current + 1) % count), SLIDE_MS);
    return () => clearInterval(timer);
  }, [still, count]);

  if (!count) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label={`${brand} — العروض`}
      style={{ position: "relative", width: "100%", overflow: "hidden", background: theme.paper, borderBottom: `1px solid ${theme.line}` }}
    >
      <style>{`
.st-slider-track{display:flex;width:${count * 100}%;transition:transform 700ms cubic-bezier(.22,.61,.36,1);will-change:transform}
/* One shape at every width: a fixed ratio, capped. Before this the band was a min-height, so on a wide
   screen the photograph filled 1425×520 and the product was cropped top and bottom. */
.st-slide{position:relative;flex:0 0 ${100 / count}%;aspect-ratio:2.4/1;max-height:620px;min-height:0}
/* object-position keeps the product in frame when the ratio does crop: a centred crop of a tall object
   cuts its head and its foot. */
.st-slide img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 38%;display:block}
/* Two scrims: one rising from the bottom, where the words sit, and one from the reading edge. The old
   single side-gradient left white text on a bright grey band on a phone. */
.st-slide-scrim{position:absolute;inset:0;background:linear-gradient(0deg,rgba(0,0,0,.8) 0%,rgba(0,0,0,.52) 34%,rgba(0,0,0,.18) 62%,rgba(0,0,0,0) 100%),linear-gradient(90deg,rgba(0,0,0,.55) 0%,rgba(0,0,0,0) 60%)}
/* Room is reserved under the call to action for the dots: they used to be drawn on top of it on a phone,
   where the one button that sells was hidden behind them. */
.st-slide-body{position:absolute;inset:auto 0 0 0;padding:clamp(16px,3vw,40px);padding-bottom:calc(clamp(16px,3vw,40px) + 26px);display:grid;gap:10px;max-width:${theme.maxWidth}px;margin:0 auto;color:#fff}
/* The scale the title never had: 26px on a phone, 52 on a wide screen. */
.st-slide-title{font-size:clamp(26px,3.6vw,52px);line-height:1.12;font-family:var(--st-display);font-weight:${theme.h1.weight};letter-spacing:${theme.h1.letter};margin:0;text-shadow:0 2px 18px rgba(0,0,0,.45)}
.st-slide-line{font-size:clamp(15px,1.3vw,18px);line-height:1.55;margin:0;max-width:52ch;text-shadow:0 1px 10px rgba(0,0,0,.4)}
.st-slide-cta{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:10px 22px;border-radius:${theme.button.radius}px;background:${theme.accent};color:${theme.accentInk};font-size:15px;font-weight:${theme.button.weight};text-decoration:none;width:max-content}
.st-dots{position:absolute;inset:auto 0 10px 0;display:flex;align-items:center;gap:36px;justify-content:center;margin:0;padding:0;list-style:none}
.st-dots li{display:flex}
/* The ink is the pseudo-element, not the button. The app stylesheet gives every button a 44px minimum
   height on a phone, so a button painted with the dot colour drew an 8x44 bar sitting on the call to
   action. The button is now whatever the touch rules make it, and the dot is 8px inside it. */
.st-dot{position:relative;display:flex;align-items:center;justify-content:center;width:8px;border:0;background:transparent;padding:0;cursor:pointer}
.st-dot::before{content:"";display:block;width:8px;height:8px;border-radius:999px;border:1px solid rgba(255,255,255,.8);background:rgba(255,255,255,.4)}
/* A finger-sized target around 8px of ink. */
.st-dot::after{content:"";position:absolute;inset:-18px}
.st-dot[aria-current="true"]{width:22px}
.st-dot[aria-current="true"]::before{width:22px;background:#fff}
/* 78px on a phone: the dots button is 44 tall there, so the ink sits 32px above the bottom edge and the
   call to action keeps 24px of clear air above it. */
@media(max-width:640px){.st-slide{aspect-ratio:4/3;max-height:none}.st-slide-body{padding:16px;padding-bottom:78px}}
@media(prefers-reduced-motion:reduce){.st-slider-track{transition:none}}
      `}</style>
      <div ref={track} className="st-slider-track" style={{ transform: `translateX(${index * (100 / count)}%)` }}>
        {banners.map((banner, position) => (
          <div
            key={`${banner.image}-${position}`}
            className="st-slide"
            role="group"
            aria-roledescription="slide"
            aria-label={`${position + 1} من ${count}`}
            aria-hidden={position === index ? undefined : true}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={banner.image} alt={altFor(banner.alt, banner.decorative).alt || banner.title || brand} loading={position === 0 ? "eager" : "lazy"} />
            <span className="st-slide-scrim" aria-hidden="true" />
            <div className="st-slide-body">
              {banner.title ? <p className="st-slide-title">{banner.title}</p> : null}
              {banner.line ? <p className="st-slide-line">{banner.line}</p> : null}
              {banner.cta && banner.href ? (
                <a className="st-slide-cta" href={banner.href} tabIndex={position === index ? undefined : -1}>
                  {banner.cta}
                </a>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      {count > 1 ? (
        <ul className="st-dots">
          {banners.map((banner, position) => (
            <li key={`dot-${banner.image}-${position}`}>
              <button
                type="button"
                className="st-dot"
                // Out of the app-wide 44px minimum-height rule: the dot is 8px of ink, and the room a
                // finger needs comes from its ::after, not from a 44-pixel-tall button.
                data-compact
                aria-current={position === index}
                aria-label={`بانر ${position + 1}`}
                onClick={() => setIndex(position)}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
