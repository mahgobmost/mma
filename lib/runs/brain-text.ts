// A brand-brain value is whatever the field's owner typed: a sentence, a list, or a small
// object. The prompt used to hand a non-string value to the model as raw JSON, and the model
// copied that JSON into a text field — which the judge caps at 4 per dimension, because the
// copy is read by a person. The value is written as readable lines here instead, so nothing
// machine-shaped ever reaches the text.
//
// What counts as readable: a sentence stays a sentence; a list becomes «أ · ب · ج»; an object
// becomes «مفتاح: قيمة» pairs joined the same way, and a list of objects becomes one line per
// object. Nothing is invented and nothing is dropped: every key and every value survives.
export function readableValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") {
    // A field saved through autofill or a form arrives as a string that holds JSON:
    // «{\"name\":\"ساعة T Ultra\",\"price\":\"1300 جنيه\"}». Handing that string over as it is
    // puts the JSON in the prompt, the writer copies it, and the judge caps the copy at 4. A
    // string that is really JSON is read as JSON and written back out as text.
    const text = value.trim();
    const unwrapped = unwrapJsonString(text);
    return unwrapped === null ? text : unwrapped;
  }
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    const lines = value.map((item) => readableValue(item)).filter((line) => line.length > 0);
    // A list of flat values reads as one line; a list of objects reads as one line each.
    const flat = lines.every((line) => !line.includes("\n") && !line.includes(" · "));
    return flat ? lines.join(" · ") : lines.join("\n");
  }
  if (typeof value === "object") {
    const pairs: string[] = [];
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      const text = readableValue(inner);
      if (text.length > 0) pairs.push(`${key}: ${text}`);
    }
    return pairs.join(" · ");
  }
  return String(value);
}


/**
 * A string that is really JSON, written as readable text. Null when the string is not JSON, so
 * the caller can keep the original word for word.
 */
function unwrapJsonString(text: string): string | null {
  // One object, whole string.
  if (text.startsWith("{") || text.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (parsed !== null && typeof parsed === "object") return readableValue(parsed);
    } catch {
      // Not one object: it may be one object per line, which is the shape a list field is
      // saved in — the products field at the customer's project is exactly this.
    }
  }
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) return null;
  const parts: string[] = [];
  let unwrappedAny = false;
  for (const line of lines) {
    const one = line.startsWith("{") || line.startsWith("[") ? unwrapJsonString(line) : null;
    if (one === null) {
      parts.push(line);
      continue;
    }
    unwrappedAny = true;
    if (one.length > 0) parts.push(one);
  }
  return unwrappedAny ? parts.join("\n") : null;
}

/** One brand-brain field as a prompt line: «- field [TAG]: value». */
export function brainLine(field: string, tag: string, value: unknown, confidence?: string | null): string {
  const marks = confidence ? `${tag}/${confidence}` : tag;
  const text = readableValue(value);
  return `- ${field} [${marks}]: ${text}`;
}
