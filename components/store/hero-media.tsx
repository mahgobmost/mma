// The shop's opening frame: one film, or one photograph that breathes.
//
// Three rules decide everything here. The words sit where the picture is quiet — the component lays a
// warm gradient over the media so white type stays readable on any photo. Motion is gentle and slow: a
// video loops muted, or a still drifts from 1.0 to 1.08 over ten seconds and back. And motion is never
// forced: a visitor whose system asks for less, or whose connection is metered, gets a still picture.
//
// Nothing is a carousel. There is one frame, and it is the same frame on a phone.
import { useEffect, useState } from "react";
import Link from "next/link";
import type { StoreTheme } from "@/lib/store/themes";
import type { StoreHeroMedia } from "@/lib/store/hero";

export function StoreHeroMedia({
  media,
  eyebrow,
  title,
  line,
  href,
  label,
  theme,
  tall = true,
}: {
  media: StoreHeroMedia;
  eyebrow: string;
  title: string;
  line: string | null;
  href: string;
  label: string;
  theme: StoreTheme;
  /** The home hero is tall; an editorial band between sections is short. */
  tall?: boolean;
}) {
  // Two reasons to stay still, both read after mount so the server and the first paint agree.
  const [allowed, setAllowed] = useState(true);
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const saveData = Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
    setAllowed(!reduce && !saveData);
  }, []);
  const moving = allowed && media.motion;

  return (
    <section className={`st-hero-media${tall ? "" : " is-band"}`} aria-label={title}>
      <style>{`
.st-hero-media{position:relative;overflow:hidden;background:var(--st-accent,#b25c74);isolation:isolate}
.st-hero-media:not(.is-band){height:clamp(420px,72vh,660px)}
.st-hero-media.is-band{height:clamp(240px,34vw,360px)}
.st-hero-media img,.st-hero-media video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.st-hero-media img.is-drift{animation:st-drift 10s ease-in-out infinite alternate}
@keyframes st-drift{from{transform:scale(1) translate3d(0,0,0)}to{transform:scale(1.08) translate3d(-1.5%,-1%,0)}}
.st-hero-media .st-hero-scrim{position:absolute;inset:0;background:
linear-gradient(to top,rgba(58,22,36,.9) 0%,rgba(58,22,36,.55) 42%,rgba(58,22,36,.12) 74%),
linear-gradient(to left,rgba(58,22,36,.5) 0%,rgba(58,22,36,.14) 48%,rgba(58,22,36,0) 72%)}
.st-hero-inner{position:relative;z-index:1;height:100%;max-width:var(--st-max,1180px);margin:0 auto;padding:0 var(--st-gutter,20px);display:flex;flex-direction:column;justify-content:flex-end;gap:12px;padding-bottom:clamp(28px,5vw,60px);color:#fff}
.st-hero-media.is-band .st-hero-inner{justify-content:center;padding-bottom:0}
.st-hero-eyebrow{font-size:11px;letter-spacing:2.6px;text-transform:uppercase;font-weight:700;opacity:.9}
.st-hero-title{margin:0;font-weight:800;line-height:1.06;letter-spacing:-.8px;font-size:clamp(24px,5vw,var(--st-h1,64px));max-width:15ch;text-shadow:0 2px 24px rgba(0,0,0,.35)}
.st-hero-line{margin:0;font-size:clamp(14px,1.6vw,17px);line-height:1.7;max-width:44ch;opacity:.95;text-shadow:0 1px 12px rgba(0,0,0,.45)}
.st-hero-cta{align-self:flex-start;margin-top:8px;display:inline-flex;align-items:center;justify-content:center;min-height:50px;padding:0 30px;border-radius:var(--st-radius,2px);background:var(--st-accent,#b25c74);color:var(--st-accent-ink,#fff);font-weight:700;font-size:14px;letter-spacing:.6px;text-transform:uppercase;text-decoration:none;border:1px solid rgba(255,255,255,.35);transition:background .2s ease,transform .2s ease}
.st-hero-cta:hover{background:color-mix(in srgb,var(--st-accent,#b25c74) 78%,#000);transform:translateY(-1px)}
.st-hero-inner.is-in>*{animation:st-rise .6s ease both}
.st-hero-inner.is-in>*:nth-child(2){animation-delay:.08s}
.st-hero-inner.is-in>*:nth-child(3){animation-delay:.16s}
.st-hero-inner.is-in>*:nth-child(4){animation-delay:.24s}
@keyframes st-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.st-hero-media img.is-drift{animation:none}.st-hero-inner.is-in>*{animation:none}}
@media(max-width:600px){.st-hero-cta{align-self:stretch;width:100%}}
`}</style>
      {media.video && moving ? (
        <video autoPlay muted loop playsInline preload="metadata" poster={media.image ?? undefined}>
          <source src={media.video} />
        </video>
      ) : media.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={media.image} alt={title} className={moving ? "is-drift" : undefined} />
      ) : null}
      <div className="st-hero-scrim" />
      <div className={`st-hero-inner${allowed ? " is-in" : ""}`}>
        <span className="st-hero-eyebrow">{eyebrow}</span>
        <h1 className="st-hero-title">{title}</h1>
        {line ? <p className="st-hero-line">{line}</p> : null}
        <Link className="st-hero-cta" href={href}>{label}</Link>
      </div>
    </section>
  );
}
