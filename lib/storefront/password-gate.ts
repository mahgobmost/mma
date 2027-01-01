// كلمة سر المتجر: بابٌ بكلمة يعرفها صاحب المتجر، مش حساب.
//
// Same shape as وضع الصيانة — the storefront has no server-side session to ask, so the way in is a
// word the owner shares, and the browser keeps a cookie afterwards — with three differences that make
// it a lock rather than a flag:
//   • the word is never stored. What is stored is a PBKDF2 hash and its salt, so a copy of the row is
//     not a copy of the password;
//   • the cookie is signed with the server's own key and carries nothing the visitor can write, so a
//     cookie is only valid for the shop and the hash it was issued for — change the password and every
//     old cookie stops opening the door;
//   • a wrong word costs a limited number of tries (the route applies the limit), because a word a
//     script can guess a thousand times a minute is not a lock.
//
// Absent means open: a page whose options carry no gate renders its children exactly as before, so
// deploying this cannot close a shop.
export const GATE_COOKIE = "mma_store_gate";
export const GATE_DAYS = 7;
export const GATE_ITERATIONS = 120_000;

export type Gate = { salt: string; hash: string; iterations: number };

function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function readGate(options: unknown): Gate | null {
  const raw = (options as { gate?: Partial<Gate> } | null | undefined)?.gate;
  if (!raw || typeof raw.hash !== "string" || !raw.hash.trim() || typeof raw.salt !== "string" || !raw.salt.trim()) return null;
  const iterations = Number(raw.iterations);
  return {
    salt: raw.salt,
    hash: raw.hash,
    iterations: Number.isFinite(iterations) && iterations >= 10_000 ? Math.floor(iterations) : GATE_ITERATIONS,
  };
}

export function gateOn(options: unknown): boolean {
  return readGate(options) !== null;
}

async function derive(password: string, salt: string, iterations: number): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations },
    key,
    256,
  );
  return hex(bits);
}

/** A fresh salt and hash for a new password. The plain word is not kept anywhere. */
export async function makeGate(password: string, random: () => number = Math.random): Promise<Gate> {
  const bytes = new Uint8Array(16);
  for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(random() * 256);
  const salt = hex(bytes.buffer);
  return { salt, hash: await derive(password, salt, GATE_ITERATIONS), iterations: GATE_ITERATIONS };
}

/** A comparison that does not answer «how much of it was right». */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let index = 0; index < a.length; index += 1) diff |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return diff === 0;
}

export async function checkPassword(password: string, gate: Gate): Promise<boolean> {
  if (!password) return false;
  return same(await derive(password, gate.salt, gate.iterations), gate.hash);
}

/**
 * The cookie's value: a signature over the shop and the hash it was issued for. Two shops with the same
 * password get different cookies, and a password change makes every old cookie worthless without a list
 * of sessions to revoke.
 */
export async function gateCookieValue(slug: string, gate: Gate, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`${slug}:${gate.hash}`));
  return hex(signature);
}

export async function gateCookieValid(input: { slug: string; options: unknown; cookie: string | null; secret: string | null }): Promise<boolean> {
  const gate = readGate(input.options);
  if (!gate) return true;
  // No signing key means no cookie can be trusted — the shop stays closed rather than opening to a
  // forged one. Fail closed, always: an open door is the failure mode that cannot be undone.
  if (!input.secret) return false;
  if (!input.cookie) return false;
  return same(input.cookie, await gateCookieValue(input.slug, gate, input.secret));
}

/**
 * The key the gate's cookies are signed with — and only a secret, never a value the browser is given.
 * The anon key is public by design (it ships in every page), so it can never stand in here: a visitor
 * who knows the signing key can mint their own cookie for any shop.
 */
export function gateSecret(): string | null {
  const secret = (process.env.MMA_GATE_SECRET ?? "").trim();
  return secret.length >= 16 ? secret : null;
}

/** A password a shop may set: long enough to be a lock, short enough to be typed on a phone. */
export function passwordProblem(password: string): string | null {
  const value = password.trim();
  if (value.length < 6) return "كلمة السر لازم 6 حروف أو أرقام على الأقل.";
  if (value.length > 64) return "كلمة السر طويلة — 64 حرف أقصى.";
  return null;
}
