// Feature flags: one global default per key, and an override per organization.
//
// The spec's flags section lists beta, experimental, internal, enterprise and disabled, and says a
// feature can be enabled per organization. The rule that keeps this honest: a key nobody registered
// is OFF and named — a typo must not turn a feature on, and an unknown flag must not be read as
// "the default", because the default of a flag that does not exist is nothing at all.

export type Flag = { key: string; default_enabled: boolean; description: string | null };

export type OrgFlag = { organization_id: string; flag_key: string; enabled: boolean; updated_at?: string | null };

export type Resolution = {
  key: string;
  enabled: boolean;
  source: "organization" | "default" | "unknown";
  note: string;
};

/** What a flag resolves to for one organization, and why. */
export function resolveFlag(key: string, flags: Flag[], overrides: OrgFlag[], organizationId: string): Resolution {
  const flag = flags.find((candidate) => candidate.key === key);
  if (!flag) {
    return { key, enabled: false, source: "unknown", note: `العلم «${key}» مش مسجّل — بيتقرا مقفول` };
  }
  const override = overrides.find((row) => row.flag_key === key && row.organization_id === organizationId);
  if (override) {
    return { key, enabled: override.enabled, source: "organization", note: `مظبوط للمنظمة على ${override.enabled ? "مفتوح" : "مقفول"}` };
  }
  return { key, enabled: flag.default_enabled, source: "default", note: `الافتراضي ${flag.default_enabled ? "مفتوح" : "مقفول"}` };
}

export function resolveAll(flags: Flag[], overrides: OrgFlag[], organizationId: string): Resolution[] {
  return flags.map((flag) => resolveFlag(flag.key, flags, overrides, organizationId));
}

/**
 * The keys this build actually reads. A flag not on this list is a promise nobody keeps — the screen
 * says so instead of showing a switch that does nothing.
 *
 * Data keys are lowercase (the key shape requires it); the code reads them as uppercase environment
 * settings. That mapping happens in one place, below, so a comparison somewhere else cannot drift.
 */
export const ENFORCED_FLAGS: string[] = ["gateway_guard", "peer_review", "approval_gates", "framework_reason"];

/** Where each one is read. Named so the screen can point at the file instead of saying "the code". */
export const ENFORCED_READ_AT: Record<string, string> = {
  gateway_guard: "middleware.ts",
  peer_review: "lib/runs/peer.ts",
  approval_gates: "lib/runs/gates.ts",
  framework_reason: "lib/runs/framework-choice.ts",
};

/** A data key, whatever case it arrived in. */
export function canonicalKey(key: string): string {
  return (key ?? "").trim().toLowerCase();
}

/** The environment setting the code reads for a data key. */
export function envName(key: string): string {
  return canonicalKey(key).toUpperCase();
}

/** The one comparison: does this build read this key? Case-insensitive on both sides. */
export function flagEnforced(key: string, enforced: string[] = ENFORCED_FLAGS): boolean {
  const wanted = canonicalKey(key);
  return enforced.some((entry) => canonicalKey(entry) === wanted);
}

/** The file that reads it, or null when nothing does. */
export function readAt(key: string, readAtMap: Record<string, string> = ENFORCED_READ_AT): string | null {
  const wanted = canonicalKey(key);
  const found = Object.keys(readAtMap).find((entry) => canonicalKey(entry) === wanted);
  return found ? readAtMap[found] ?? null : null;
}

/**
 * What an unset environment setting reads as. All four are read with a positive check (`=== "on"`),
 * so anything else — unset, empty, "true", "1" — is off. Stated here so the screen does not have to
 * guess, and so a future flag has to declare it.
 */
/** The four are environment settings, not rows: flipping the row does not change what the code reads. */
export const ENV_BACKED_FLAGS: string[] = ["gateway_guard", "peer_review", "approval_gates", "framework_reason"];

export function envBacked(key: string): boolean {
  const wanted = canonicalKey(key);
  return ENV_BACKED_FLAGS.some((entry) => canonicalKey(entry) === wanted);
}

export function unsetDefault(key: string): "on" | "off" {
  return flagEnforced(key) ? "off" : "off";
}

export function unenforced(flags: Flag[]): Flag[] {
  return flags.filter((flag) => !flagEnforced(flag.key));
}

export type FlagProblem = { code: string; message: string };

export function flagProblems(input: { key: string; description?: string | null }): FlagProblem[] {
  const problems: FlagProblem[] = [];
  const key = (input.key ?? "").trim();
  if (!key) problems.push({ code: "key_missing", message: "العلم من غير مفتاح" });
  else if (!/^[a-z][a-z0-9_.-]{2,40}$/.test(key)) problems.push({ code: "key_shape", message: "المفتاح لازم حروف صغيرة وأرقام ونقطة أو شرطة، من ٣ لـ٤١ حرف" });
  if ((input.description ?? "").trim().length === 0) problems.push({ code: "description_missing", message: "العلم لازم وصف — من غير وصف محدش يعرف بيفتح إيه" });
  return problems;
}

/** A flag is a promise about behaviour: it is only real when something reads it. */
export function flagState(resolution: Resolution, enforced: string[] = ENFORCED_FLAGS): { label: string; tone: "ok" | "muted" | "warn" } {
  if (resolution.source === "unknown") return { label: "مش مسجّل", tone: "warn" };
  if (!flagEnforced(resolution.key, enforced)) {
    return { label: resolution.enabled ? "مفتوح (مش مقروء في الكود)" : "مقفول (مش مقروء في الكود)", tone: "muted" };
  }
  return { label: resolution.enabled ? "مفتوح" : "مقفول", tone: "ok" };
}

/**
 * The whole story for one flag, in the words the screen shows: is it read, where, what does an unset
 * setting mean, and — the part that stops a wrong decision — whether flipping this row does anything.
 */
export type FlagDetail = {
  label: string;
  tone: "ok" | "muted" | "warn";
  enforced: boolean;
  readAt: string | null;
  envName: string;
  unsetDefault: "on" | "off";
  /** True only when changing this row changes behaviour. For the environment settings it does not. */
  rowControls: boolean;
  note: string;
};

export function flagDetail(resolution: Resolution, enforced: string[] = ENFORCED_FLAGS): FlagDetail {
  const state = flagState(resolution, enforced);
  const isEnforced = flagEnforced(resolution.key, enforced);
  const where = readAt(resolution.key);
  const unset = unsetDefault(resolution.key);
  const note = !isEnforced
    ? "مفيش حاجة في الكود بتقرا المفتاح ده — الفلاج مقفول أو مفتوح على الورق بس."
    : `بيتقرا من إعداد التشغيل ${envName(resolution.key)} في ${where ?? "ملف مش معروف"}، والافتراضي لو مش متضبط: ${unset === "on" ? "مفتوح" : "مقفول"}. الصف ده بيسجل النية — القيمة الفعلية بتتقرا من الإعداد وقت التشغيل.`;
  return {
    label: state.label,
    tone: state.tone,
    enforced: isEnforced,
    readAt: where,
    envName: envName(resolution.key),
    unsetDefault: unset,
    rowControls: isEnforced && !envBacked(resolution.key),
    note,
  };
}
