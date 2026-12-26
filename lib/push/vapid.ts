// The VAPID identity the browser subscribes to.
//
// The public half is public by definition: it travels to the browser and to the push service in
// every request. The private half never appears in a file or in this repository — it lives as a
// Worker secret named VAPID_PRIVATE_KEY, holding the JWK of the same key pair. A deploy from the
// repo replaces plain variables but leaves secrets alone, which is exactly what this needs.
export const VAPID_PUBLIC_KEY = "BLIcLZL02wfSayqUMIoVnGPdjRcY8cWhRC8LaRn6_nbWFr7N6I6yHVDtdxCsnlbIZkXy6O4bfCVEMpwY42_d6HQ";

/** Where a push service sends a complaint about this sender. */
export const VAPID_SUBJECT = "mailto:mahgobmost@gmail.com";

/** The private key, parsed from the secret. Null means push is not configured on this deployment. */
export function vapidPrivateJwk(env: Record<string, string | undefined> = process.env): JsonWebKey | null {
  const raw = (env.VAPID_PRIVATE_KEY ?? "").trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as JsonWebKey;
    if (parsed.kty !== "EC" || !parsed.d || !parsed.x || !parsed.y) return null;
    return parsed;
  } catch {
    return null;
  }
}
