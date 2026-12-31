// Which build of the template a published page was made with.
//
// A published page keeps its own finished HTML, so a fix to the form or the pixel never reaches a page
// that was published before it — the page runs the code of the day it was published, and the only way
// to know is to remember which day that was. This constant is that memory: the publish path stamps it
// on the page, and the list compares it. Bump it whenever a change has to reach pages already out.
//
// The old marker (`bundlePrice` in the HTML) stays as a second answer: a page published before this
// stamp existed has no version at all, and "no version" is stale, not current.
export const RENDER_VERSION = "2026-12-31.1";

/** True when the page was built by an older template than this one. A page with no stamp is old. */
export function isStaleRender(body: unknown): boolean {
  const stored = (body as { render_version?: unknown } | null)?.render_version;
  return typeof stored !== "string" || stored !== RENDER_VERSION;
}
