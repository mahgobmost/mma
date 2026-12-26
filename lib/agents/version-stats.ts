// Did the new version beat the one before it?
//
// A version that ships without a measurement is a hope. This reads the calls that already happened —
// the writer calls, their outcomes, their durations — and groups them by prompt version, so two
// versions can be compared on the same footing. A call with no version is reported as unrecorded
// rather than folded into a version, because counting it would credit a version for work it may not
// have done.

export type CallRow = {
  agent_version_id: string | null;
  outcome: string;
  kind: string;
  duration_ms: number | null;
};

export type VersionStats = {
  versionId: string;
  calls: number;
  ok: number;
  parseErrors: number;
  httpErrors: number;
  /** Share of calls that came back usable. Null when there were no calls at all. */
  okPercent: number | null;
  avgMs: number | null;
};

/** Minimum calls before two versions can be compared. Below it the answer is "not enough data". */
export const MIN_CALLS_TO_COMPARE = 10;

function avg(values: number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

export function statsByVersion(rows: CallRow[]): VersionStats[] {
  const groups = new Map<string, CallRow[]>();
  for (const row of rows) {
    if (!row.agent_version_id) continue;
    if (row.kind !== "writer" && row.kind !== "repair") continue;
    const list = groups.get(row.agent_version_id) ?? [];
    list.push(row);
    groups.set(row.agent_version_id, list);
  }
  return [...groups.entries()]
    .map(([versionId, list]) => {
      const ok = list.filter((row) => row.outcome === "ok").length;
      const parseErrors = list.filter((row) => row.outcome === "parse_error").length;
      const httpErrors = list.filter((row) => row.outcome === "http_error").length;
      return {
        versionId,
        calls: list.length,
        ok,
        parseErrors,
        httpErrors,
        okPercent: list.length ? Math.round((ok / list.length) * 1000) / 10 : null,
        avgMs: avg(list.map((row) => row.duration_ms).filter((value): value is number => typeof value === "number")),
      };
    })
    .sort((a, b) => b.calls - a.calls);
}

/** Calls that carry no version. Shown as a number so a missing key is visible, not silent. */
export function unrecorded(rows: CallRow[]): number {
  return rows.filter((row) => !row.agent_version_id && (row.kind === "writer" || row.kind === "repair")).length;
}

export type Comparison = { status: "better" | "worse" | "same" | "not_enough_data"; detail: string };

/**
 * Compare two versions on the calls they actually had. Below the floor the answer is not "same" — it
 * is "not enough data", because a 3-call sample that happens to be perfect says nothing.
 */
export function compareVersions(before: VersionStats, after: VersionStats): Comparison {
  if (before.calls < MIN_CALLS_TO_COMPARE || after.calls < MIN_CALLS_TO_COMPARE) {
    return {
      status: "not_enough_data",
      detail: `محتاج ${MIN_CALLS_TO_COMPARE} نداء لكل نسخة على الأقل — عندنا ${before.calls} و${after.calls}.`,
    };
  }
  const a = before.okPercent ?? 0;
  const b = after.okPercent ?? 0;
  if (Math.abs(a - b) < 1) return { status: "same", detail: `الاتنين عند ${a}% نداء سليم.` };
  return b > a
    ? { status: "better", detail: `الجديدة ${b}% مقابل ${a}% — أحسن بـ${Math.round((b - a) * 10) / 10} نقطة.` }
    : { status: "worse", detail: `الجديدة ${b}% مقابل ${a}% — أوحش بـ${Math.round((a - b) * 10) / 10} نقطة.` };
}
