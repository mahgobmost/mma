// The gateway's version: one header names the API version, and an unknown one is refused by name.
//
// A version is a promise about the shape of the JSON. Adding a field is not a new version; changing
// one is. The list below is the only place that decides what a caller may ask for.

export const CURRENT_VERSION = "2026-12";

export const SUPPORTED_VERSIONS = ["2026-12"] as const;

export type VersionDecision = { ok: boolean; version: string; message?: string };

/** `X-API-Version: 2026-12`, or nothing at all, which means the current version. */
export function resolveVersion(header: string | null | undefined): VersionDecision {
  const asked = (header ?? "").trim();
  if (!asked) return { ok: true, version: CURRENT_VERSION };
  if ((SUPPORTED_VERSIONS as readonly string[]).includes(asked)) return { ok: true, version: asked };
  return {
    ok: false,
    version: CURRENT_VERSION,
    message: `النسخة ${asked} مش مدعومة. المتاح: ${SUPPORTED_VERSIONS.join(" · ")}`,
  };
}

export function versionHeaders(version: string): Record<string, string> {
  return { "X-API-Version": version, "X-API-Versions": SUPPORTED_VERSIONS.join(",") };
}
