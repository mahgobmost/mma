// Which build of the template a published page was made with.
//
// A published page keeps its own finished HTML, so a fix to the form or the pixel never reaches a page
// that was published before it — the page runs the code of the day it was published, and the only way
// to know is to remember which day that was. This constant is that memory: the publish path stamps it
// on the page, and the list compares it. Bump it whenever a change has to reach pages already out.
//
// The old marker (`bundlePrice` in the HTML) stays as a second answer: a page published before this
// stamp existed has no version at all, and "no version" is stale, not current.
// Bumped from 2026-12-31.1 for two template fixes that have to reach pages already out:
//   · the currency pixel in `landing-pixel-currency` (a page sent the wrong currency with its events),
//   · and the `currency` line that was flipping the page's numbers into pounds.
// A page stamped with an older version is what the «أعد نشر» button is for, so this number is the switch
// that makes it appear. Raise it in the same commit as the template change it belongs to — never on its
// own, and never without the reason written here: the next person has to know what they are reprinting.
// Bumped from 2026-12-31.3: the page now carries the shop's type scale and frame tokens (one scale for
// every theme: sizes, weights, line heights, radii, the card shadow and its hover), and the merchant's own
// face is loaded next to the self-hosted pair. A page already out prints the old sizes and the old frames,
// so it goes on the republish list.
// Bumped from 2026-12-31.2: the struck price and its «خصم» badge now print only when the merchant turned
// the control on and stated a price higher than what she charges. A page already out carries the badge
// its old template computed, and this bump is what puts it on the republish list.
// Bumped from 2026-12-31.5: a page with no price was handing the shopper a `0` where the price goes —
// the bar's total and the order's own `bundlePrice` were both zero, which reads as «free». An unknown
// price is now `null` and the bar prints «—». The struck price's two comparisons also became explicit
// numbers instead of `?? 0`, so a page that states no old price cannot print one.
export const RENDER_VERSION = "2026-12-31.6";

/** True when the page was built by an older template than this one. A page with no stamp is old. */
export function isStaleRender(body: unknown): boolean {
  const stored = (body as { render_version?: unknown } | null)?.render_version;
  return typeof stored !== "string" || stored !== RENDER_VERSION;
}
