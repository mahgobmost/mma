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

/**
 * The object a small model writes when it is nearly right.
 *
 * Measured on a real stage: finish_reason=stop with 5,884 characters and JSON.parse refused it. A
 * stopped answer is not a cut answer, so the fault is in the text — a smart quote, a trailing comma,
 * a newline inside a string. Each of those is repaired here by rule, and the parse is attempted once
 * more; anything still unparseable is reported with its opening characters so the next look is a
 * reading, not a guess.
 */
export function lenientJson(slice: string): unknown | null {
  const cleaned = slice
    // A curly quote becomes the Arabic one, not a straight quote: a straight quote inside a JSON
    // string ends the string, which is the fault being repaired in the first place.
    .replace(/[\u201c\u201e]/g, "«")
    .replace(/[\u201d]/g, "»")
    .replace(/[\u2018]/g, "‹")
    .replace(/[\u2019]/g, "›")
    .replace(/,\s*([}\]])/g, "$1")
    // A raw newline or tab inside a string is invalid JSON; escaped, it is the same text.
    .replace(/[\u0000-\u001f]+/g, " ");
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

/**
 * رد اتقطع في نصه.
 *
 * موديل بيرجع كائن JSON طويل بيتقطع عند سقف التوكِنات، فيبقى «مش JSON صالح» وكل الشغل اللي فيه يضيع —
 * وده اللي كان بيوقف مرحلة التموضع بعد تلات محاولات. الحل مش محاولة رابعة بنفس الطلب: بنقفل الكائن
 * اللي اتكتب فعلًا (نشيل آخر عنصر ناقص ونقفل الأقواس) ونسيب الباقي يتحفظ.
 */
export function repairTruncatedJson(text: string): unknown | null {
  const start = text.indexOf("{");
  if (start === -1) return null;
  const open: string[] = [];
  let inString = false;
  let escaped = false;
  // آخر مكان قيمته اكتملت، والمكدس ساعتها — عشان نقفل من نقطة صحيحة مش من آخر فاصلة.
  let goodIndex = -1;
  let goodStack: string[] = [];
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{" || ch === "[") open.push(ch);
    else if (ch === "}" || ch === "]") {
      open.pop();
      if (open.length === 0) return null;
      goodIndex = i;
      goodStack = [...open];
    }
  }
  if (goodIndex === -1) return null;
  const closers = [...goodStack].reverse().map((ch) => (ch === "{" ? "}" : "]")).join("");
  const slice = text.slice(start, goodIndex + 1) + closers;
  return lenientJson(slice);
}

/**
 * A key without quotes: `confidence: 100` inside an otherwise good object.
 *
 * Measured on a real run: two stages, two different repair rounds, the same fault — the model wrote
 * `confidence` as a bare key, `JSON.parse` refused the whole 3,212-character answer, the stage fell
 * back to an empty object, and the screen said «حقل مطلوب ناقص» thirteen times. The answer was
 * complete; one pair of quotes was missing.
 *
 * The scan tracks strings so a colon inside a value is never touched, and only quotes what sits in a
 * key position: right after `{` or `,`.
 */
export function quoteBareKeys(text: string): { text: string; quoted: number } {
  let out = "";
  let inString = false;
  let escaped = false;
  let quoted = 0;
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "{" || ch === ",") {
      out += ch;
      i += 1;
      // whitespace, then a bare identifier, then a colon = a key without quotes.
      let j = i;
      while (j < text.length && /\s/.test(text[j]!)) j += 1;
      const key = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(text.slice(j))?.[0] ?? "";
      if (key) {
        let k = j + key.length;
        while (k < text.length && /\s/.test(text[k]!)) k += 1;
        if (text[k] === ":") {
          out += text.slice(i, j) + `"${key}"`;
          quoted += 1;
          i = k;
          continue;
        }
      }
      out += text.slice(i, j);
      i = j;
      continue;
    }
    out += ch;
    i += 1;
  }
  return { text: out, quoted };
}

/** How the answer was read, so the log can say which repair was needed instead of guessing. */
export type ParsedModel = { value: unknown; how: "clean" | "quoted_keys" | "lenient" | "truncated" | "none"; detail: string };

/**
 * One way to read a model's answer, with the repair it needed named.
 *
 * The order is the one that changes the text least first: the answer as written, then the same
 * answer with bare keys quoted, then the lenient repair (smart quotes, trailing commas), then the
 * truncated-JSON repair. `how` is what the call log records — «unparseable» alone sent us looking
 * for a cut answer when the real fault was a missing pair of quotes.
 */
export function parseModelJson(text: string): ParsedModel {
  const clean = extractJson(text);
  if (clean !== null) return { value: clean, how: "clean", detail: "" };
  const quoted = quoteBareKeys(text);
  if (quoted.quoted > 0) {
    const fixed = extractJson(quoted.text);
    if (fixed !== null) return { value: fixed, how: "quoted_keys", detail: `${quoted.quoted} مفتاح من غير تنصيص` };
  }
  const lenient = lenientJson(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  if (lenient !== null) return { value: lenient, how: "lenient", detail: "علامات تنصيص أو فواصل مش стандарт" };
  const truncated = repairTruncatedJson(text);
  if (truncated !== null) return { value: truncated, how: "truncated", detail: "الكائن مش مغلق" };
  return { value: null, how: "none", detail: parseFailure(text) };
}

/**
 * Why the parse failed, in words that point at the place: the JSON error, the position, and the line.
 *
 * «unparseable» is not a diagnosis: it sent two hours of work after a cut answer that never happened.
 */
export function parseFailure(text: string): string {
  try {
    JSON.parse(text);
    return "الرد اتفكّ";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const at = /position (\d+)/.exec(message)?.[1];
    const position = at ? Number(at) : -1;
    const line = position >= 0 ? text.slice(0, position).split("\n").length : -1;
    const near = position >= 0 ? JSON.stringify(text.slice(Math.max(0, position - 40), position + 40)) : "";
    return `الرد وصل (${text.length} حرف) بس مش مقروء: ${message}${line > 0 ? ` · سطر ${line}` : ""}${near ? ` · عند ${near}` : ""}`;
  }
}
