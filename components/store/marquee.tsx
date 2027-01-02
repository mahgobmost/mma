// The moving band between sections: one line of promises, drifting slowly.
//
// It is not decoration. A cash-on-delivery shopper scrolls a long page asking the same three questions
// — do I pay up front, do you deliver to me, can I return it — and this answers them once more without
// taking a section of its own. Pure CSS, no JavaScript, no layout shift: the track is duplicated so the
// loop has no seam, and a visitor who asked their system for less motion gets the line standing still.
import type { StoreTheme } from "@/lib/store/themes";

/**
 * The promises the bar at the top of every page already makes, as patterns.
 *
 * The marquee carried the same three lines for a fourth time on the page. The merchant's own words are
 * hers to keep — a line about a bundle or a season stays — but a line that only repeats the bar is noise,
 * and noise on a promise makes the promise cheaper. The guard lives here, not in the page, so no future
 * page can bring the repetition back by passing the same lines again.
 */
const ALREADY_SAID = [/^الدفع عند الاستلام$/, /^الشحن حسب المحافظة$/, /^استرجاع خلال \d+ يوم$/];

/** Spaces collapsed, diacritics and tatweel gone, «·»/«—»/«-» read as spaces: compare the meaning. */
export function marqueeKey(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[·•—–\-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The marquee's lines without the ones the announcement bar already said. */
export function marqueeLines(items: string[]): string[] {
  return items.filter((item) => {
    const key = marqueeKey(item);
    return key.length > 0 && !ALREADY_SAID.some((pattern) => pattern.test(key));
  });
}

export function StoreMarquee({ items }: { theme?: StoreTheme; items: string[] }) {
  const kept = marqueeLines(items);
  if (!kept.length) return null;
  const line = [...kept, ...kept];
  return (
    <section className="st-marquee" aria-label="وعود المتجر">
      <style>{`
/* مقاسات المرجع (fluffbluff): شريط ٤٧px، نص ١٥.٥/٧٠٠، فاصل نقطة ذهبية، دورة ٣٠ ثانية.
   الألوان من الثيم (أكسنت + نصه)، فالمتجر اللي عايز كحلي/جولد بيحطهم في اللوحة مش في الكود. */
.st-marquee{background:var(--st-accent);color:var(--st-accent-ink);overflow:hidden;border-block:1px solid color-mix(in srgb,var(--st-accent-ink) 22%,transparent)}
.st-marquee-track{display:flex;width:max-content;animation:st-marquee 30s linear infinite}
.st-marquee-track span{display:inline-flex;align-items:center;gap:16px;padding:13px 34px 13px 0;font-size:15.5px;font-weight:700;letter-spacing:0;line-height:1.3;white-space:nowrap}
.st-marquee-track span::after{content:"";width:6px;height:6px;border-radius:999px;background:color-mix(in srgb,var(--st-accent-ink) 70%,transparent);margin-inline-start:34px}
@keyframes st-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}
.st-marquee:hover .st-marquee-track{animation-play-state:paused}
@media(prefers-reduced-motion:reduce){.st-marquee-track{animation:none;width:auto;flex-wrap:wrap;justify-content:center}}
`}</style>
      <div className="st-marquee-track">
        {line.map((item, index) => (
          // اللفة بتحتاج النص مرتين عشان ميبقاش فيه فاصل. النسخة التانية **للعين بس**: من غير
          // `aria-hidden` قارئ الشاشة بيقرا كل وعد مرتين — نفس الجملة بنفس النبرة، مرتين.
          <span key={`${item}-${index}`} aria-hidden={index >= kept.length ? true : undefined}>{item}</span>
        ))}
      </div>
    </section>
  );
}
