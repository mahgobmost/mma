// A merchant's own HTML, made safe before it reaches a live page.
//
// The rule this file follows: keep the words and the structure, drop everything that can run. A tag
// not on the list loses its tags but keeps its text, an attribute not on the list is removed, and a
// link or an image source that is not http(s) is removed with the element that carried it. There is
// no DOM here: this runs in the renderer, in the API route, and in a test, and all three must agree.

const ALLOWED_TAGS = new Set([
  "p", "br", "strong", "b", "em", "i", "u", "s", "ul", "ol", "li", "h2", "h3", "h4", "h5", "h6",
  "blockquote", "a", "img", "figure", "figcaption", "span", "div", "table", "thead", "tbody", "tr", "td", "th", "hr", "small",
]);

/** Tags whose whole content goes, not just the tag: their text is code, not words. */
const DROP_WITH_CONTENT = new Set(["script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math", "form", "input", "button", "textarea", "select", "option", "link", "meta", "base"]);

const GLOBAL_ATTRS = new Set(["class", "title", "dir", "lang"]);
const TAG_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height", "loading", "decoding"]),
  td: new Set(["colspan", "rowspan"]),
  th: new Set(["colspan", "rowspan", "scope"]),
};

const SAFE_URL = /^(https?:\/\/|\/|#|mailto:|tel:)/i;

function escAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function cleanAttrs(tag: string, raw: string, removed: string[]): string {
  const allowed = TAG_ATTRS[tag];
  const out: string[] = [];
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(raw))) {
    const name = (match[1] ?? "").toLowerCase();
    const value = match[3] ?? match[4] ?? match[5] ?? "";
    if (name.startsWith("on") || name === "style" || name === "srcdoc" || name === "formaction") {
      removed.push(`${tag}[${name}]`);
      continue;
    }
    const ok = GLOBAL_ATTRS.has(name) || allowed?.has(name);
    if (!ok) {
      removed.push(`${tag}[${name}]`);
      continue;
    }
    if ((name === "href" || name === "src") && !SAFE_URL.test(value.trim())) {
      removed.push(`${tag}[${name}=${value.slice(0, 24)}]`);
      continue;
    }
    out.push(value === "" ? name : `${name}="${escAttr(value)}"`);
  }
  if (tag === "a" && out.some((attr) => attr.startsWith("target="))) {
    const rel = out.find((attr) => attr.startsWith("rel="));
    const hardened = 'rel="noopener noreferrer nofollow"';
    if (rel) out[out.indexOf(rel)] = hardened;
    else out.push(hardened);
  }
  return out.length ? ` ${out.join(" ")}` : "";
}

/**
 * The HTML that may reach the page, and what was taken out of it. A merchant who pasted a script
 * gets his words, not a silent hole: `removed` is what the editor can tell him about.
 */
export function sanitizeHtml(input: string): { html: string; removed: string[] } {
  const removed: string[] = [];
  let html = String(input ?? "").replace(/<!--[\s\S]*?-->/g, "");

  // Elements whose content is code: removed whole, closing tag and all, before anything else runs.
  for (const tag of DROP_WITH_CONTENT) {
    const pair = new RegExp(`<${tag}\\b[\\s\\S]*?<\\/${tag}>`, "gi");
    const selfClosing = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
    if (pair.test(html)) removed.push(`<${tag}>`);
    html = html.replace(pair, "").replace(selfClosing, "");
  }

  html = html.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g, (_all, closing: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      // Unknown but harmless-looking tags lose the tag and keep their words.
      removed.push(`<${tag}>`);
      return "";
    }
    if (closing) return `</${tag}>`;
    return `<${tag}${cleanAttrs(tag, rawAttrs, removed)}>`;
  });

  // A stray "<" that never formed a tag would otherwise be read as one by a browser.
  html = html.replace(/<(?![a-zA-Z/])/g, "&lt;");
  return { html, removed: [...new Set(removed)] };
}
