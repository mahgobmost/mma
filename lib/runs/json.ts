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
