// A merchant's own CSS, kept to the section it was written for.
//
// A developer asked to restyle one block should not have to guess which of the page's rules wins, and
// a pasted rule must not be able to reach the rest of the page or the checkout button. So the CSS is
// scoped by prefixing every selector with the section's own attribute — `[data-block="hero"] .price` —
// and the dangerous parts of CSS are refused rather than trusted.

const MAX_LENGTH = 20000;

/** What CSS may not carry into a page we render: a way out of the style element, or a URL that runs. */
export function sanitizeCss(input: string): string {
  let css = String(input ?? "").slice(0, MAX_LENGTH);
  // CSS never contains a `<`: every way out of the style element needs one. Dropping the character
  // closes the whole class of attacks instead of listing the tags that exist today.
  css = css.replace(/</g, "");
  // Importing a stylesheet is a request the merchant did not make from this page.
  css = css.replace(/@import[^;]*;?/gi, "");
  // Old IE's expression() and the javascript: scheme are code, not style.
  css = css.replace(/expression\s*\(/gi, "(");
  css = css.replace(/javascript\s*:/gi, "");
  css = css.replace(/behavior\s*:/gi, "");
  return css.trim();
}

/** Split CSS into rules without a full parser: enough for the shapes a person writes by hand. */
function splitRules(css: string): Array<{ selectors: string[]; body: string } | { at: string; inner: string }> {
  const out: Array<{ selectors: string[]; body: string } | { at: string; inner: string }> = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        const chunk = css.slice(start, i + 1).trim();
        start = i + 1;
        if (!chunk) continue;
        const open = chunk.indexOf("{");
        const head = chunk.slice(0, open).trim();
        const body = chunk.slice(open + 1, chunk.lastIndexOf("}"));
        if (head.startsWith("@")) {
          // A block at-rule keeps its body and has its inner rules scoped in turn.
          out.push({ at: head, inner: body });
        } else {
          out.push({ selectors: head.split(",").map((s) => s.trim()).filter(Boolean), body });
        }
      }
    }
  }
  return out;
}

/** The same CSS, with every selector required to start inside `scope`. */
export function scopeCss(css: string, scope: string): string {
  const clean = sanitizeCss(css);
  if (!clean) return "";
  const rules = splitRules(clean);
  const parts: string[] = [];
  for (const rule of rules) {
    if ("at" in rule) {
      const inner = scopeCss(rule.inner, scope);
      if (inner) parts.push(`${rule.at}{${inner}}`);
      continue;
    }
    const selectors = rule.selectors
      // `:root` and `html` cannot be scoped to a section; refusing them is clearer than silently
      // rewriting them into something that does not match.
      .filter((selector) => !/^(:root|html|body)\b/i.test(selector))
      .map((selector) => (/^(from|to|\d+%)$/.test(selector) ? selector : `${scope} ${selector}`));
    if (selectors.length) parts.push(`${selectors.join(",")}{${rule.body}}`);
  }
  return parts.join("\n");
}

/** Every section's own CSS plus the page's, ready to sit inside the page's style element. */
export function customCssBlock(pageCss: string | undefined, sectionCss: Record<string, string> | undefined): string {
  const parts: string[] = [];
  const page = sanitizeCss(pageCss ?? "");
  if (page) parts.push(page);
  for (const [key, css] of Object.entries(sectionCss ?? {})) {
    const scoped = scopeCss(css, `[data-block="${String(key).replace(/["\\]/g, "")}"]`);
    if (scoped) parts.push(scoped);
  }
  return parts.join("\n");
}
