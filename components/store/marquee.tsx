// The moving band between sections: one line of promises, drifting slowly.
//
// It is not decoration. A cash-on-delivery shopper scrolls a long page asking the same three questions
// — do I pay up front, do you deliver to me, can I return it — and this answers them once more without
// taking a section of its own. Pure CSS, no JavaScript, no layout shift: the track is duplicated so the
// loop has no seam, and a visitor who asked their system for less motion gets the line standing still.
import type { StoreTheme } from "@/lib/store/themes";

export function StoreMarquee({ theme, items }: { theme: StoreTheme; items: string[] }) {
  if (!items.length) return null;
  const line = [...items, ...items];
  return (
    <section className="st-marquee" aria-label="Shop promises" style={{ background: theme.accent, color: theme.accentInk }}>
      <style>{`
.st-marquee{overflow:hidden;border-block:1px solid color-mix(in srgb,var(--st-accent) 70%,#000)}
.st-marquee-track{display:flex;width:max-content;animation:st-marquee 34s linear infinite}
.st-marquee-track span{display:inline-flex;align-items:center;gap:14px;padding:12px 22px;font-size:11px;font-weight:700;letter-spacing:2.4px;text-transform:uppercase;white-space:nowrap}
.st-marquee-track span::after{content:"";width:5px;height:5px;border-radius:999px;background:currentColor;opacity:.55}
@keyframes st-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.st-marquee:hover .st-marquee-track{animation-play-state:paused}
@media(prefers-reduced-motion:reduce){.st-marquee-track{animation:none;width:auto;flex-wrap:wrap;justify-content:center}}
`}</style>
      <div className="st-marquee-track">
        {line.map((item, index) => (
          <span key={`${item}-${index}`}>{item}</span>
        ))}
      </div>
    </section>
  );
}
