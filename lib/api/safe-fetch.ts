// A URL a person typed, fetched by the server: the two things that makes dangerous.
//
// The domain check fetches whatever it is given. Left open, that is a way to reach the machine the code
// runs on and everything beside it — `169.254.169.254` answers with cloud credentials, `localhost:5432`
// answers with a database, and a name that resolves to a private address does the same without looking
// like it. Nothing here resolves DNS (a Worker cannot), so the rule is: a literal address must be public,
// a name must not be one of the reserved suffixes, and a redirect is followed only while it stays inside
// the same rules.
const PRIVATE_V4 = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./,
  /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
];

const RESERVED_SUFFIXES = ["localhost", ".localhost", ".local", ".internal", ".home.arpa", ".onion"];

/** True for an address or a name that must not be fetched: loopback, private, link-local, reserved. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return true;
  if (RESERVED_SUFFIXES.some((suffix) => host === suffix || host.endsWith(suffix))) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return PRIVATE_V4.some((pattern) => pattern.test(host));
  // A single label is an internal name on most networks, and never a public domain.
  return !host.includes(".");
}

/**
 * The URL to fetch, or null when it is not a public http(s) address.
 *
 * Ports are pinned to the scheme's own: a public name on port 5432 is a database, not a website, and the
 * check has no business reaching it.
 */
export function publicUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (isPrivateHost(url.hostname)) return null;
  if (url.port && url.port !== "80" && url.port !== "443") return null;
  return url;
}

export type SafeFetch = { ok: true; status: number; text: string; finalUrl: string } | { ok: false; reason: string };

/** Fetch a public page, following redirects only while each hop stays public. */
export async function safeFetch(raw: string, init: RequestInit = {}, hops = 0): Promise<SafeFetch> {
  const url = publicUrl(raw);
  if (!url) return { ok: false, reason: "not_public" };
  if (hops > 3) return { ok: false, reason: "too_many_redirects" };
  try {
    const response = await fetch(url.toString(), { ...init, redirect: "manual" });
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get("location");
      if (!next) return { ok: false, reason: "unreachable" };
      return safeFetch(new URL(next, url).toString(), init, hops + 1);
    }
    return { ok: true, status: response.status, text: response.ok ? await response.text() : "", finalUrl: url.toString() };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}
