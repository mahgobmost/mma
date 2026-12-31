"use client";
// The shop's opening band, sliding.
//
// Three pictures that change on their own every five seconds, with dots and arrows a thumb can reach,
// and a dark scrim under the words so a title stays readable on a bright photo. It pauses while a
// pointer or a finger is on it, stops for good when the visitor asks the system for less motion, and
// never moves focus or steals a scroll.
//
// Nothing here invents a slide: each one is a real product the shop holds, or a slide the merchant
// wrote in her page options. A shop with no pictures gets the plain band instead of a carousel of
// empty frames.
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { StoreTheme } from "@/lib/store/themes";

export type HeroSlide = {
  image: string;
  title: string;
  line: string | null;
  href: string;
  label: string;
};

const INTERVAL = 5000;

export default function HeroSlider({ slides, theme, eyebrow }: { slides: HeroSlide[]; theme: StoreTheme; eyebrow: string }) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const timer = useRef<number | null>(null);
  const count = slides.length;

  const go = useCallback(
    (next: number) => {
      if (!count) return;
      setAt(((next % count) + count) % count);
    },
    [count],
  );

  useEffect(() => {
    // A visitor who asked her system not to animate gets the first slide and the arrows.
    if (count < 2 || paused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    timer.current = window.setInterval(() => setAt((current) => (current + 1) % count), INTERVAL);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [count, paused]);

  if (!count) return null;
  const slide = slides[at] ?? slides[0];

  return (
    <section
      className="st-slider"
      aria-roledescription="carousel"
      aria-label={eyebrow}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      style={{ position: "relative", background: theme.ink }}
    >
      <style>{`
.st-slider{--h:clamp(320px,58vw,560px)}
.st-slide{position:relative;height:var(--h);overflow:hidden}
.st-slide img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;transform:scale(1);transition:transform 6s linear}
.st-slide img.is-ken{transform:scale(1.04)}
@media(prefers-reduced-motion:reduce){.st-slide img{transition:none}.st-slide img.is-ken{transform:none}}
/* Two layers, because one is not enough on a product photo that already carries its own label:
   the bottom band keeps the words readable whatever the picture is, and the side band darkens only
   the half the words sit on — the side that starts the line, right in Arabic and left in English. */
.st-slide-scrim{position:absolute;inset:0;background:
linear-gradient(to top,rgba(58,22,36,.9) 0%,rgba(58,22,36,.66) 34%,rgba(58,22,36,.26) 62%,rgba(58,22,36,.1) 100%),
linear-gradient(to left,rgba(58,22,36,.58) 0%,rgba(58,22,36,.2) 46%,rgba(58,22,36,0) 68%)}
.st-slide-in{position:relative;height:100%;max-width:var(--st-max,1180px);margin:0 auto;padding:0 var(--st-gutter,20px);display:flex;flex-direction:column;justify-content:flex-end;gap:10px;padding-bottom:clamp(22px,4vw,44px);color:#fff}
.st-slide-eyebrow{font-size:11px;letter-spacing:2px;text-transform:uppercase;opacity:.85;font-weight:700}
.st-slide-title{margin:0;font-weight:800;line-height:1.15;font-size:clamp(24px,4.4vw,46px);letter-spacing:-.4px;text-shadow:0 1px 18px rgba(0,0,0,.45);max-width:18ch}
.st-slide-line{margin:0;font-size:clamp(13px,1.6vw,16px);line-height:1.7;opacity:.95;max-width:44ch;text-shadow:0 1px 12px rgba(0,0,0,.5)}
.st-slide-cta{align-self:flex-start;margin-top:6px;display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 26px;background:var(--st-accent,#b25c74);color:var(--st-accent-ink,#fff);text-decoration:none;font-weight:700;font-size:14px;letter-spacing:.6px;border-radius:var(--st-radius,2px)}
.st-dots{position:absolute;bottom:14px;inset-inline-start:0;inset-inline-end:0;display:flex;align-items:center;gap:8px;justify-content:center;pointer-events:none}
.st-dot{pointer-events:auto}
.st-dot{width:26px;height:3px;flex:0 0 auto;align-self:center;border:0;padding:0;background:rgba(255,255,255,.42);cursor:pointer}
.st-dot[aria-current="true"]{background:var(--st-accent-ink,#fff)}
.st-arrow{position:absolute;top:50%;transform:translateY(-50%);width:40px;height:40px;border:0;border-radius:999px;background:rgba(255,255,255,.86);color:#111;display:none;place-items:center;cursor:pointer}
@media(min-width:768px){.st-arrow{display:grid}.st-arrow.prev{inset-inline-start:12px}.st-arrow.next{inset-inline-end:12px}}
`}</style>
      {slides.map((item, index) => {
        const active = index === at;
        return (
          <div
            className={`st-slide${active ? " is-on" : ""}`}
            key={`${item.href}-${index}`}
            aria-hidden={active ? undefined : true}
            style={{
              // A fade of 600ms and then stillness for the rest of the five seconds: the picture settles,
              // it does not keep moving. A slow 4% push on the visible frame is the only motion left.
              opacity: active ? 1 : 0,
              transition: "opacity 600ms ease",
              position: index === 0 ? "relative" : "absolute",
              inset: index === 0 ? undefined : 0,
              pointerEvents: active ? "auto" : "none",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.image}
              alt=""
              fetchPriority={index === 0 ? "high" : "auto"}
              decoding="async"
              className={active ? "is-ken" : ""}
            />
            <div className="st-slide-scrim" aria-hidden="true" />
            <div className="st-slide-in">
              <span className="st-slide-eyebrow">{eyebrow}</span>
              <h1 className="st-slide-title">{item.title}</h1>
              {item.line ? <p className="st-slide-line">{item.line}</p> : null}
              <Link className="st-slide-cta" href={item.href} tabIndex={active ? 0 : -1}>
                {item.label}
              </Link>
            </div>
          </div>
        );
      })}

      {count > 1 ? (
        <>
          <button type="button" className="st-arrow prev" aria-label="Back" onClick={() => go(at - 1)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button type="button" className="st-arrow next" aria-label="Next" onClick={() => go(at + 1)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <div className="st-dots" role="tablist" aria-label="Slides">
            {slides.map((item, index) => (
              <button
                key={`${item.href}-${index}`}
                type="button"
                role="tab"
                aria-current={index === at}
                aria-label={`السلايد ${index + 1}`}
                className="st-dot"
                onClick={() => go(index)}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
