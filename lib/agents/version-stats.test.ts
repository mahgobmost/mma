import { describe, expect, it } from "vitest";
import { MIN_CALLS_TO_COMPARE, compareVersions, statsByVersion, unrecorded, type CallRow } from "./version-stats";

const rows = (version: string | null, ok: number, parse: number, ms = 1000): CallRow[] => [
  ...Array.from({ length: ok }, () => ({ agent_version_id: version, outcome: "ok", kind: "writer", duration_ms: ms })),
  ...Array.from({ length: parse }, () => ({ agent_version_id: version, outcome: "parse_error", kind: "writer", duration_ms: ms })),
];

describe("stats per version", () => {
  it("groups by version and counts outcomes", () => {
    const stats = statsByVersion([...rows("v1", 3, 1), ...rows("v2", 1, 3)]);
    const v1 = stats.find((entry) => entry.versionId === "v1")!;
    expect(v1.calls).toBe(4);
    expect(v1.ok).toBe(3);
    expect(v1.parseErrors).toBe(1);
    expect(v1.okPercent).toBe(75);
  });

  it("leaves a version with no calls out instead of inventing a zero row", () => {
    expect(statsByVersion(rows(null, 2, 0))).toEqual([]);
  });

  it("counts a call with no version separately, and never as a version", () => {
    expect(unrecorded([...rows(null, 2, 1), ...rows("v1", 1, 0)])).toBe(3);
    expect(statsByVersion(rows(null, 2, 1))).toHaveLength(0);
  });

  it("ignores judge calls, which belong to the judge's own model", () => {
    const judge: CallRow = { agent_version_id: "v1", outcome: "ok", kind: "judge", duration_ms: 500 };
    expect(statsByVersion([...rows("v1", 1, 0), judge])[0]!.calls).toBe(1);
  });

  it("averages only the durations that exist", () => {
    const withNull: CallRow[] = [
      { agent_version_id: "v1", outcome: "ok", kind: "writer", duration_ms: null },
      { agent_version_id: "v1", outcome: "ok", kind: "writer", duration_ms: 2000 },
    ];
    expect(statsByVersion(withNull)[0]!.avgMs).toBe(2000);
  });
});

describe("comparing two versions", () => {
  const big = (ok: number, parse: number) => statsByVersion(rows("x", ok, parse))[0]!;

  it("refuses a verdict on a thin sample", () => {
    expect(compareVersions(big(3, 0), big(0, 3)).status).toBe("not_enough_data");
  });
  it("calls it better when the new one comes back usable more often", () => {
    const result = compareVersions(big(MIN_CALLS_TO_COMPARE, 10), big(MIN_CALLS_TO_COMPARE, 1));
    expect(result.status).toBe("better");
    expect(result.detail).toContain("%");
  });
  it("calls it worse when it regresses", () => {
    expect(compareVersions(big(MIN_CALLS_TO_COMPARE, 1), big(MIN_CALLS_TO_COMPARE, 10)).status).toBe("worse");
  });
  it("calls it the same inside a point", () => {
    expect(compareVersions(big(10, 0), big(10, 0)).status).toBe("same");
  });
});
