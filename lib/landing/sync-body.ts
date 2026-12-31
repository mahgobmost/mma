// What a price sync is allowed to change on a page that is already published.
//
// The sync reads every page's body once, then walks them: fetching each shop's product page takes
// seconds, and the write used to be built from the body it had read before that walk. So a sync that
// started before a republish wrote its stale copy back afterwards — the old HTML, the old
// `render_version`, and no `backup` — and the republish the merchant had just watched succeed was
// undone two seconds later. The audit log showed the size going 55 KB → 110 KB → 55 KB on every press.
//
// The rule this file enforces: the patch is built from the body as it stands now, and the keys that
// describe *which build of the page is live* are never taken from an older copy. A price sync may
// change the facts, and may re-render the HTML with the current template — but it stamps the version
// it rendered with, and it keeps the page it replaced.
export type SyncBody = Record<string, unknown> & {
  html?: unknown;
  render_version?: unknown;
  backup?: unknown;
  facts?: unknown;
};

export function syncBodyPatch(
  fresh: SyncBody,
  facts: Record<string, unknown>,
  renderedHtml: string | null,
  version: string,
  now: string,
): SyncBody {
  const patch: SyncBody = { ...fresh, facts };
  if (renderedHtml === null) return patch;
  // The page being replaced is kept, the same way a republish keeps it: the way back is a button, and
  // it only exists while the old HTML is still on the row.
  if (typeof fresh.html === "string" && fresh.html !== renderedHtml) {
    patch.backup = { html: fresh.html, options: (fresh as { options?: unknown }).options ?? null, at: now };
  }
  patch.html = renderedHtml;
  patch.render_version = version;
  return patch;
}
