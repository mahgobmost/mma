// Taking secrets out of text before it is logged, shown, or handed to another system.
//
// The product carries three kinds of thing that must not travel: provider keys, the caller's own
// bearer token, and the customer's phone number. An error message that echoes the request, a log
// line that prints the headers, or a toast that repeats the body will leak all three without anyone
// deciding to. So redaction is a function with tests, not a habit.
//
// What it keeps is enough to debug: the shape, the length and the last four characters of a key, and
// the last three digits of a phone number.

const PHONE = /(\+?\d{1,3}[\s-]?)?0?1[0-9]{9}\b/g;
const BEARER = /\b(bearer|token|authorization)\s+[A-Za-z0-9._\-]{8,}/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b/g;
const OPENAI = /\bsk-[A-Za-z0-9_-]{16,}\b/g;
const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;
const NAMED_SECRET = /\b([A-Z][A-Z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD))\s*[=:]\s*["']?([^\s"',}]{8,})/g;
const ORG_KEY = /\bbma_[A-Za-z0-9]{8,}\b/g;

export type Redaction = { text: string; hits: number };

function tail(value: string, keep = 4): string {
  return value.length <= keep ? "…" : `…${value.slice(-keep)}`;
}

/** The text, with each secret replaced by what it was and where it ended — never by nothing. */
export function redact(input: string): Redaction {
  if (!input) return { text: "", hits: 0 };
  let hits = 0;
  let text = input;

  const replace = (pattern: RegExp, build: (match: string, ...groups: string[]) => string): void => {
    text = text.replace(pattern, (match: string, ...groups: string[]) => {
      hits += 1;
      return build(match, ...groups.map((group) => String(group ?? "")));
    });
  };

  replace(PRIVATE_KEY, () => "[مفتاح خاص محجوب]");
  replace(JWT, (match) => `[JWT محجوب${tail(match)}]`);
  replace(OPENAI, (match) => `[مفتاح مزوّد محجوب${tail(match)}]`);
  replace(ORG_KEY, (match) => `[مفتاح منظمة محجوب${tail(match)}]`);
  replace(BEARER, (match, label) => `${label ?? "token"} [محجوب]`);
  replace(NAMED_SECRET, (_match, name) => `${name} [محجوب]`);
  replace(PHONE, (match) => `[رقم محجوب${tail(match.replace(/\D/g, ""), 3)}]`);

  return { text, hits };
}

/** For a message a person reads: the same redaction, and nothing said about it. */
export function redactForMessage(input: string): string {
  return redact(input).text;
}

/**
 * A value from the environment, printed by its name only. The point is that a log line can say
 * "the key is set" without ever being able to say what it is.
 */
export function describeSecret(name: string, env: Record<string, string | undefined> = process.env): string {
  const value = (env[name] ?? "").trim();
  if (!value) return `${name}: مش متضبط`;
  return `${name}: متضبط (${value.length} حرف، بينتهي بـ${tail(value)})`;
}
