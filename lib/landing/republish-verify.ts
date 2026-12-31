// Did the row that came back actually change?
//
// A republish counted a page as done when the write answered with a row. The live check found a page
// the report called «اتعاد نشرها» while its stored HTML was byte-for-byte the old one and its
// `render_version` was still the previous build — the counter said three, the database held two. A row
// coming back proves the write was accepted, not that the page this build renders is the page that is
// stored.
//
// So the answer is read back and compared: the version this build stamps, and the exact HTML it built.
// Anything that does not match is a page that is still serving the old code, and it is named as such
// instead of being counted.
export type RepublishVerdict = "ok" | "render_version" | "html" | "missing";

export function republishVerdict(
  body: { html?: unknown; render_version?: unknown } | null | undefined,
  html: string,
  version: string,
): RepublishVerdict {
  if (!body || typeof body !== "object") return "missing";
  if (body.render_version !== version) return "render_version";
  if (body.html !== html) return "html";
  return "ok";
}
