// Pull the first JSON object out of a model answer, tolerating fences and prose.
// Lives in its own module because both the writer path and the judge path need it,
// and the judge must not import the executor that calls it.
/**
 * The first balanced JSON object in a text, braces and strings respected.
 *
 * A model that wraps its object in prose, or writes a "}" inside a copy line, used to lose the
 * whole answer: first "{" to last "}" is not the object when either end sits inside a quote.
 * This walks the text once and stops at the brace that closes the object it opened.
 */
function balanced(text: string): string | null {
  const start = text.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

export function extractJson(text: string): unknown | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate: string = fenced?.[1] ?? text;
  const slice = balanced(candidate);
  if (slice === null) return null;
  try {
    return JSON.parse(slice);
  } catch {
    return null;
  }
}
